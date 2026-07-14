import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { GrammarService } from './grammar.service';
import { CheckGrammarDto } from './dto/check-grammar.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('grammar')
export class GrammarController {
  constructor(private grammarService: GrammarService) {}

  // Grammar checking is CPU-bound and could be hit repeatedly by a client
  // typing in an editor, so it gets a tighter throttle than the rest of the API.
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('check')
  check(@Body() dto: CheckGrammarDto) {
    return this.grammarService.check(dto.content);
  }
}
