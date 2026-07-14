import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { NotesService } from './notes.service';
import { CreateNoteDto } from './dto/create-note.dto';
import { UpdateNoteDto } from './dto/update-note.dto';
import { ListNotesQueryDto } from './dto/list-notes-query.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';

@Controller('notes')
export class NotesController {
  constructor(private notesService: NotesService) {}

  // ---- Required feature: save a note passed in as markdown text ----
  @UseGuards(JwtAuthGuard)
  @Post()
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateNoteDto) {
    return this.notesService.create(user.userId, dto);
  }

  // ---- Required feature: upload a markdown FILE to save as a note ----
  @UseGuards(JwtAuthGuard)
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
    }),
  )
  async uploadNote(
    @CurrentUser() user: RequestUser,
    @UploadedFile() file: Express.Multer.File,
    @Body('title') title?: string,
    @Body('tags') tagsRaw?: string,
  ) {
    if (!file) {
      throw new BadRequestException('A markdown file must be attached under the "file" field');
    }
    if (!file.originalname.match(/\.(md|markdown)$/i)) {
      throw new BadRequestException('Only .md or .markdown files are accepted');
    }

    const content = file.buffer.toString('utf-8');
    const tags = tagsRaw
      ? tagsRaw.split(',').map((t) => t.trim()).filter(Boolean)
      : undefined;

    return this.notesService.create(user.userId, {
      title: title || file.originalname.replace(/\.(md|markdown)$/i, ''),
      content,
      tags,
    });
  }

  // ---- Required feature: list saved notes (with tag/search/pagination) ----
  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(@CurrentUser() user: RequestUser, @Query() query: ListNotesQueryDto) {
    return this.notesService.findAll(user.userId, query);
  }

  // ---- Public route: view a shared note (no auth) ----
  // Declared before ':id' so 'shared' isn't parsed as an id.
  @Get('shared/:shareToken')
  getShared(@Param('shareToken') shareToken: string) {
    return this.notesService.getPublicByShareToken(shareToken);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  findOne(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.notesService.findOneOwned(user.userId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  update(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateNoteDto,
  ) {
    return this.notesService.update(user.userId, id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  remove(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.notesService.remove(user.userId, id);
  }

  // ---- Required feature: return the rendered HTML version of the note ----
  @UseGuards(JwtAuthGuard)
  @Get(':id/render')
  render(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.notesService.render(user.userId, id);
  }

  // ---- Versioning ----
  @UseGuards(JwtAuthGuard)
  @Get(':id/versions')
  listVersions(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.notesService.listVersions(user.userId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id/versions/:versionNumber')
  getVersion(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Param('versionNumber', ParseIntPipe) versionNumber: number,
  ) {
    return this.notesService.getVersion(user.userId, id, versionNumber);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/versions/:versionNumber/revert')
  revert(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Param('versionNumber', ParseIntPipe) versionNumber: number,
  ) {
    return this.notesService.revertToVersion(user.userId, id, versionNumber);
  }

  // ---- Sharing ----
  @UseGuards(JwtAuthGuard)
  @Post(':id/share')
  share(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.notesService.createShareLink(user.userId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id/share')
  revokeShare(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.notesService.revokeShareLink(user.userId, id);
  }
}
