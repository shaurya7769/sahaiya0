import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { RealtimeGateway } from './realtime.gateway';

@Module({ controllers: [ChatController], providers: [RealtimeGateway] })
export class ChatModule {}
