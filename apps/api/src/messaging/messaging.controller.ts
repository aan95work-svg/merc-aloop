import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { MessagingService } from './messaging.service.js';

interface CreateSupportInput {
  subject?: string;
}

interface CreateProductChatInput {
  shopId: string;
  productVariantId: string;
  orderId?: string;
  subject?: string;
}

interface SendMessageInput {
  body: string;
}

interface UpdateStatusInput {
  status: 'open' | 'pending' | 'resolved';
}

@Controller('messaging')
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}

  @Post('support')
  createSupport(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateSupportInput,
  ) {
    return this.messaging.createSupportConversation(
      request.user.id,
      body.subject,
    );
  }

  @Post('product')
  createProductChat(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateProductChatInput,
  ) {
    return this.messaging.createProductConversation(
      request.user.id,
      body,
    );
  }

  @Get('mine')
  listMine(@Req() request: AuthenticatedRequest) {
    return this.messaging.listMyConversations(request.user.id);
  }

  @Get('admin')
  listAdmin(@Req() request: AuthenticatedRequest) {
    return this.messaging.listAdminConversations(request.user.id);
  }

  @Get(':conversationId/messages')
  listMessages(
    @Req() request: AuthenticatedRequest,
    @Param('conversationId') conversationId: string,
  ) {
    return this.messaging.listMessages(
      request.user.id,
      conversationId,
    );
  }

  @Post(':conversationId/messages')
  sendMessage(
    @Req() request: AuthenticatedRequest,
    @Param('conversationId') conversationId: string,
    @Body() body: SendMessageInput,
  ) {
    return this.messaging.sendMessage(
      request.user.id,
      conversationId,
      body,
    );
  }

  @Patch(':conversationId/read')
  markRead(
    @Req() request: AuthenticatedRequest,
    @Param('conversationId') conversationId: string,
  ) {
    return this.messaging.markRead(
      request.user.id,
      conversationId,
    );
  }

  @Patch('admin/:conversationId/status')
  updateStatus(
    @Req() request: AuthenticatedRequest,
    @Param('conversationId') conversationId: string,
    @Body() body: UpdateStatusInput,
  ) {
    return this.messaging.updateStatus(
      request.user.id,
      conversationId,
      body,
    );
  }
}