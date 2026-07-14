import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as crypto from 'crypto';
import { Note, NoteDocument } from './schemas/note.schema';
import { CreateNoteDto } from './dto/create-note.dto';
import { UpdateNoteDto } from './dto/update-note.dto';
import { ListNotesQueryDto } from './dto/list-notes-query.dto';
import { MarkdownService } from '../markdown/markdown.service';

@Injectable()
export class NotesService {
  constructor(
    @InjectModel(Note.name) private noteModel: Model<NoteDocument>,
    private markdownService: MarkdownService,
  ) {}

  async create(ownerId: string, dto: CreateNoteDto) {
    const { html, toc } = this.markdownService.render(dto.content);

    const note = await this.noteModel.create({
      owner: new Types.ObjectId(ownerId),
      title: dto.title,
      content: dto.content,
      tags: this.normalizeTags(dto.tags),
      versions: [{ versionNumber: 1, content: dto.content, editedAt: new Date() }],
      cachedHtml: html,
      cachedToc: toc,
    });

    return note;
  }

  async findAll(ownerId: string, query: ListNotesQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;

    const filter: Record<string, unknown> = { owner: new Types.ObjectId(ownerId) };
    if (query.tag) {
      filter.tags = query.tag;
    }
    if (query.search) {
      filter.$text = { $search: query.search };
    }

    const [items, total] = await Promise.all([
      this.noteModel
        .find(filter)
        .select('-versions -cachedHtml -cachedToc') // keep the list endpoint lightweight
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.noteModel.countDocuments(filter).exec(),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOneOwned(ownerId: string, noteId: string): Promise<NoteDocument> {
    const note = await this.noteModel.findById(noteId).exec();
    if (!note) {
      throw new NotFoundException('Note not found');
    }
    if (note.owner.toString() !== ownerId) {
      throw new ForbiddenException("You don't have access to this note");
    }
    return note;
  }

  async update(ownerId: string, noteId: string, dto: UpdateNoteDto) {
    const note = await this.findOneOwned(ownerId, noteId);

    if (dto.title !== undefined) {
      note.title = dto.title;
    }
    if (dto.tags !== undefined) {
      note.tags = this.normalizeTags(dto.tags);
    }

    if (dto.content !== undefined && dto.content !== note.content) {
      const nextVersionNumber =
        (note.versions[note.versions.length - 1]?.versionNumber || 0) + 1;
      note.versions.push({
        versionNumber: nextVersionNumber,
        content: dto.content,
        editedAt: new Date(),
      });
      note.content = dto.content;

      // Invalidate and rebuild the cached render since content changed.
      const { html, toc } = this.markdownService.render(dto.content);
      note.cachedHtml = html;
      note.cachedToc = toc;
    }

    await note.save();
    return note;
  }

  async remove(ownerId: string, noteId: string) {
    const note = await this.findOneOwned(ownerId, noteId);
    await note.deleteOne();
    return { message: 'Note deleted' };
  }

  async listVersions(ownerId: string, noteId: string) {
    const note = await this.findOneOwned(ownerId, noteId);
    return note.versions;
  }

  async getVersion(ownerId: string, noteId: string, versionNumber: number) {
    const note = await this.findOneOwned(ownerId, noteId);
    const version = note.versions.find((v) => v.versionNumber === versionNumber);
    if (!version) {
      throw new NotFoundException(`Version ${versionNumber} not found`);
    }
    return version;
  }

  async revertToVersion(ownerId: string, noteId: string, versionNumber: number) {
    const note = await this.findOneOwned(ownerId, noteId);
    const target = note.versions.find((v) => v.versionNumber === versionNumber);
    if (!target) {
      throw new NotFoundException(`Version ${versionNumber} not found`);
    }

    // Reverting creates a *new* version on top, preserving full history
    // rather than destructively rewinding it.
    const nextVersionNumber =
      (note.versions[note.versions.length - 1]?.versionNumber || 0) + 1;
    note.versions.push({
      versionNumber: nextVersionNumber,
      content: target.content,
      editedAt: new Date(),
    });
    note.content = target.content;

    const { html, toc } = this.markdownService.render(target.content);
    note.cachedHtml = html;
    note.cachedToc = toc;

    await note.save();
    return note;
  }

  async render(ownerId: string, noteId: string) {
    const note = await this.findOneOwned(ownerId, noteId);
    if (note.cachedHtml == null) {
      const { html, toc } = this.markdownService.render(note.content);
      note.cachedHtml = html;
      note.cachedToc = toc;
      await note.save();
    }
    return { html: note.cachedHtml, toc: note.cachedToc };
  }

  async createShareLink(ownerId: string, noteId: string) {
    const note = await this.findOneOwned(ownerId, noteId);
    if (!note.shareToken) {
      note.shareToken = crypto.randomBytes(16).toString('hex');
    }
    note.isPublic = true;
    await note.save();
    return { shareToken: note.shareToken };
  }

  async revokeShareLink(ownerId: string, noteId: string) {
    const note = await this.findOneOwned(ownerId, noteId);
    note.isPublic = false;
    note.shareToken = null;
    await note.save();
    return { message: 'Share link revoked' };
  }

  async getPublicByShareToken(shareToken: string) {
    const note = await this.noteModel
      .findOne({ shareToken, isPublic: true })
      .exec();
    if (!note) {
      throw new NotFoundException('This shared note does not exist or is no longer public');
    }
    if (note.cachedHtml == null) {
      const { html, toc } = this.markdownService.render(note.content);
      note.cachedHtml = html;
      note.cachedToc = toc;
      await note.save();
    }
    return {
      title: note.title,
      html: note.cachedHtml,
      toc: note.cachedToc,
      updatedAt: (note as any).updatedAt,
    };
  }

  private normalizeTags(tags?: string[]): string[] {
    if (!tags) return [];
    return Array.from(
      new Set(tags.map((t) => t.trim().toLowerCase()).filter((t) => t.length > 0)),
    );
  }
}
