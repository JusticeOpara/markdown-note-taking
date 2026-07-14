import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// A thin wrapper so we can extend it later (e.g. to support optional auth
// on public routes) without touching every controller.
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
