import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/auth-user';
import { AssistantService } from './assistant.service';

export class AskDto {
  @ApiProperty({ example: 'What is the status of my job?' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  question!: string;
}

@ApiTags('assistant')
@ApiBearerAuth()
@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  /** Answers from the caller's own records and the platform rules, with citations. Read-only. */
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('ask')
  @HttpCode(200)
  ask(@CurrentUser() user: AuthUser, @Body() body: AskDto) {
    return this.assistant.ask(user, body.question);
  }
}
