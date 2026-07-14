import { IsString, MaxLength, MinLength } from 'class-validator';

export class CheckGrammarDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50000)
  content: string;
}
