import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { AccessService } from '../common/access.service';
import { AuthUser, CurrentUser } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';

export class SendMessageDto {
  @ApiProperty() @IsString() @Length(1, 4000) body!: string;
  @ApiPropertyOptional({ description: 'The quote revision this message is about' }) @IsOptional() @IsUUID() quoteId?: string;
}

export class MessagesQuery {
  @ApiPropertyOptional({ description: 'Only messages after this time' }) @IsOptional() @Type(() => Date) @IsDate() after?: Date;
}

/** Job-linked chat: every conversation belongs to one request, so negotiation stays with its quotes. */
@ApiTags('chat')
@ApiBearerAuth()
@Controller('requests/:id/messages')
export class ChatController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: MessagesQuery) {
    if (!(await this.access.canAccessConversation(user, id))) throw new NotFoundException('Conversation not found');
    return this.prisma.message.findMany({
      where: { conversation: { requestId: id }, ...(q.after ? { createdAt: { gt: q.after } } : {}) },
      include: { sender: { select: { id: true, displayName: true } } },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
  }

  @Post()
  async send(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SendMessageDto) {
    if (!(await this.access.canAccessConversation(user, id))) throw new NotFoundException('Conversation not found');
    if (dto.quoteId) {
      const q = await this.prisma.quote.count({ where: { id: dto.quoteId, requestId: id } });
      if (!q) throw new NotFoundException('Quote not found on this request');
    }
    return this.prisma.$transaction(async (tx) => {
      const convo = await tx.conversation.findUniqueOrThrow({ where: { requestId: id } });
      const msg = await tx.message.create({
        data: { conversationId: convo.id, senderId: user.id, body: dto.body, quoteId: dto.quoteId },
        include: { sender: { select: { id: true, displayName: true } } },
      });
      await tx.outboxEvent.create({ data: { type: 'message.created', payload: { requestId: id, messageId: msg.id } } });
      return msg;
    });
  }
}
