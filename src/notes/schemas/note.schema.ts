import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type NoteDocument = HydratedDocument<Note>;

@Schema({ _id: false })
export class NoteVersion {
  @Prop({ required: true })
  versionNumber: number;

  @Prop({ required: true })
  content: string;

  @Prop({ default: Date.now })
  editedAt: Date;
}
export const NoteVersionSchema = SchemaFactory.createForClass(NoteVersion);

@Schema({ timestamps: true })
export class Note {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  owner: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 200 })
  title: string;

  // Current markdown content (source of truth for rendering).
  @Prop({ required: true })
  content: string;

  @Prop({ type: [String], default: [], index: true })
  tags: string[];

  @Prop({ type: [NoteVersionSchema], default: [] })
  versions: NoteVersion[];

  // Cached render, invalidated whenever `content` changes, so GET .../render
  // doesn't have to re-parse markdown on every request.
  @Prop({ type: String, default: null })
  cachedHtml?: string | null;

  @Prop({ type: [Object], default: [] })
  cachedToc?: Array<{ level: number; text: string; slug: string }>;

  @Prop({ default: false, index: true })
  isPublic: boolean;

  @Prop({ type: String, default: null, index: true, sparse: true, unique: true })
  shareToken?: string | null;
}

export const NoteSchema = SchemaFactory.createForClass(Note);

// Full-text search across title, content and tags.
NoteSchema.index({ title: 'text', content: 'text', tags: 'text' });
