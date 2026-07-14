import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { NotesModule } from './notes/notes.module';
import { MarkdownModule } from './markdown/markdown.module';
import { GrammarModule } from './grammar/grammar.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRoot(
      process.env.MONGODB_URI || 'mongodb://localhost:27017/markdown-notes',
    ),
    // Basic rate limiting, applied per-controller where needed (e.g. grammar check)
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 20,
      },
    ]),
    AuthModule,
    UsersModule,
    NotesModule,
    MarkdownModule,
    GrammarModule,
  ],
})
export class AppModule {}
