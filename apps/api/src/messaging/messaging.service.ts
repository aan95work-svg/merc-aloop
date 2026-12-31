import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  ne,
} from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import {
  customerOrderItems,
  customerOrders,
  messagingConversationParticipants,
  messagingConversations,
  messagingMessages,
  productVariants,
  products,
  profiles,
  shopProductPrices,
  shops,
} from '../db/schema.js';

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

@Injectable()
export class MessagingService {
  constructor(
    private readonly database: DatabaseService,
    private readonly permissions: PermissionsService,
  ) {}

  private async getRequesterType(userId: string): Promise<'customer' | 'reseller'> {
    const [shop] = await this.database.db
      .select({ id: shops.id })
      .from(shops)
      .where(eq(shops.ownerUserId, userId))
      .limit(1);

    return shop ? 'reseller' : 'customer';
  }

  async createSupportConversation(userId: string, subject?: string) {
    const requesterType = await this.getRequesterType(userId);

    const [conversation] = await this.database.db
      .insert(messagingConversations)
      .values({
        type: 'support',
        requesterUserId: userId,
        requesterType,
        subject: subject?.trim().slice(0, 200) || 'Customer support',
      })
      .returning();

    await this.database.db
      .insert(messagingConversationParticipants)
      .values({
        conversationId: conversation.id,
        userId,
        role: requesterType,
      });

    return conversation;
  }

  async createProductConversation(
    userId: string,
    input: CreateProductChatInput,
  ) {
    if (await this.getRequesterType(userId) === 'reseller') {
      throw new ForbiddenException(
        'Only customer accounts can start a product conversation.',
      );
    }

    const [listing] = await this.database.db
      .select({
        shopId: shops.id,
        resellerUserId: shops.ownerUserId,
        productId: products.id,
        variantId: productVariants.id,
        shopStatus: shops.status,
        productStatus: products.status,
        variantStatus: productVariants.status,
      })
      .from(shopProductPrices)
      .innerJoin(shops, eq(shopProductPrices.shopId, shops.id))
      .innerJoin(
        productVariants,
        eq(shopProductPrices.productVariantId, productVariants.id),
      )
      .innerJoin(
        products,
        eq(productVariants.productId, products.id),
      )
      .where(
        and(
          eq(shopProductPrices.shopId, input.shopId),
          eq(shopProductPrices.productVariantId, input.productVariantId),
        ),
      )
      .limit(1);

    if (
      !listing ||
      listing.shopStatus !== 'active' ||
      listing.productStatus !== 'active' ||
      listing.variantStatus !== 'active'
    ) {
      throw new NotFoundException(
        'This product is not currently available in that shop.',
      );
    }

    if (listing.resellerUserId === userId) {
      throw new BadRequestException(
        'You cannot start a conversation with your own shop.',
      );
    }

    if (input.orderId) {
      const [order] = await this.database.db
        .select({ id: customerOrders.id })
        .from(customerOrders)
        .where(
          and(
            eq(customerOrders.id, input.orderId),
            eq(customerOrders.customerUserId, userId),
            eq(customerOrders.shopId, listing.shopId),
            eq(customerOrders.resellerUserId, listing.resellerUserId),
          ),
        )
        .limit(1);

      if (!order) {
        throw new BadRequestException(
          'The supplied order does not belong to this customer and shop.',
        );
      }

      const [orderItem] = await this.database.db
        .select({ id: customerOrderItems.id })
        .from(customerOrderItems)
        .where(
          and(
            eq(customerOrderItems.orderId, order.id),
            eq(customerOrderItems.productVariantId, listing.variantId),
          ),
        )
        .limit(1);

      if (!orderItem) {
        throw new BadRequestException(
          'The selected product is not part of that order.',
        );
      }
    }

    const [conversation] = await this.database.db
      .insert(messagingConversations)
      .values({
        type: 'product_chat',
        requesterUserId: userId,
        requesterType: 'customer',
        resellerUserId: listing.resellerUserId,
        shopId: listing.shopId,
        productId: listing.productId,
        productVariantId: listing.variantId,
        orderId: input.orderId || null,
        subject: input.subject?.trim().slice(0, 200) || 'Product enquiry',
      })
      .returning();

    await this.database.db
      .insert(messagingConversationParticipants)
      .values([
        {
          conversationId: conversation.id,
          userId,
          role: 'customer',
        },
        {
          conversationId: conversation.id,
          userId: listing.resellerUserId,
          role: 'reseller',
        },
      ]);

    return conversation;
  }

  async listMyConversations(userId: string) {
    const rows = await this.database.db
      .select({
        conversation: messagingConversations,
        participant: messagingConversationParticipants,
      })
      .from(messagingConversationParticipants)
      .innerJoin(
        messagingConversations,
        eq(
          messagingConversationParticipants.conversationId,
          messagingConversations.id,
        ),
      )
      .where(eq(messagingConversationParticipants.userId, userId))
      .orderBy(desc(messagingConversations.updatedAt))
      .limit(100);

    return Promise.all(
      rows.map(async (row) => ({
        ...row.conversation,
        unreadCount: await this.getUnreadCount(
          row.conversation.id,
          userId,
          row.participant.lastReadAt,
        ),
      })),
    );
  }

  async listAdminConversations(adminUserId: string) {
    await this.permissions.requirePermission(
      adminUserId,
      'messaging.support.manage',
    );

    const rows = await this.database.db
      .select({
        conversation: messagingConversations,
        requesterName: profiles.displayName,
        requesterUid: profiles.uid,
      })
      .from(messagingConversations)
      .innerJoin(
        profiles,
        eq(messagingConversations.requesterUserId, profiles.id),
      )
      .where(eq(messagingConversations.type, 'support'))
      .orderBy(desc(messagingConversations.updatedAt))
      .limit(200);

    return Promise.all(
      rows.map(async (row) => {
        const [lastMessage] = await this.database.db
          .select({
            body: messagingMessages.body,
            senderUserId: messagingMessages.senderUserId,
            createdAt: messagingMessages.createdAt,
          })
          .from(messagingMessages)
          .where(
            eq(
              messagingMessages.conversationId,
              row.conversation.id,
            ),
          )
          .orderBy(desc(messagingMessages.createdAt))
          .limit(1);

        return {
          ...row.conversation,
          requesterName: row.requesterName,
          requesterUid: row.requesterUid,
          lastMessage: lastMessage ?? null,
        };
      }),
    );
  }

  private async getUnreadCount(
    conversationId: string,
    userId: string,
    lastReadAt: Date | null,
  ): Promise<number> {
    const conditions = [
      eq(messagingMessages.conversationId, conversationId),
      ne(messagingMessages.senderUserId, userId),
    ];

    const messages = lastReadAt
      ? await this.database.db
          .select({ id: messagingMessages.id })
          .from(messagingMessages)
          .where(
            and(
              ...conditions,
              gt(messagingMessages.createdAt, lastReadAt),
            ),
          )
      : await this.database.db
          .select({ id: messagingMessages.id })
          .from(messagingMessages)
          .where(and(...conditions));

    return messages.length;
  }

  private async getAccessibleConversation(
    userId: string,
    conversationId: string,
  ) {
    const [conversation] = await this.database.db
      .select()
      .from(messagingConversations)
      .where(eq(messagingConversations.id, conversationId))
      .limit(1);

    if (!conversation) {
      throw new NotFoundException('Conversation not found.');
    }

    const [participant] = await this.database.db
      .select()
      .from(messagingConversationParticipants)
      .where(
        and(
          eq(messagingConversationParticipants.conversationId, conversationId),
          eq(messagingConversationParticipants.userId, userId),
        ),
      )
      .limit(1);

    if (participant) {
      return { conversation, participant, admin: false };
    }

    const permission =
      conversation.type === 'support'
        ? 'messaging.support.manage'
        : 'messaging.product_chat.manage';

    const allowed = await this.permissions.hasPermission(
      userId,
      permission,
    );

    if (!allowed) {
      throw new ForbiddenException(
        'You are not allowed to access this conversation.',
      );
    }

    return { conversation, participant: null, admin: true };
  }

  async listMessages(userId: string, conversationId: string) {
    await this.getAccessibleConversation(userId, conversationId);

    return this.database.db
      .select({
        id: messagingMessages.id,
        senderUserId: messagingMessages.senderUserId,
        body: messagingMessages.body,
        createdAt: messagingMessages.createdAt,
      })
      .from(messagingMessages)
      .where(eq(messagingMessages.conversationId, conversationId))
      .orderBy(asc(messagingMessages.createdAt))
      .limit(500);
  }

  async sendMessage(
    userId: string,
    conversationId: string,
    input: SendMessageInput,
  ) {
    const body = input.body?.trim();

    if (!body || body.length > 5000) {
      throw new BadRequestException(
        'Message must contain between 1 and 5000 characters.',
      );
    }

    const access = await this.getAccessibleConversation(
      userId,
      conversationId,
    );

    if (access.conversation.status === 'resolved') {
      throw new BadRequestException(
        'This conversation is resolved and cannot receive new messages.',
      );
    }

    if (access.admin && access.conversation.type === 'support') {
      await this.database.db
        .insert(messagingConversationParticipants)
        .values({
          conversationId,
          userId,
          role: 'support_agent',
        })
        .onConflictDoNothing();
    }

    const [message] = await this.database.db
      .insert(messagingMessages)
      .values({
        conversationId,
        senderUserId: userId,
        body,
      })
      .returning();

    await this.database.db
      .update(messagingConversations)
      .set({
        lastMessageAt: message.createdAt,
        updatedAt: message.createdAt,
        status: access.conversation.type === 'support'
          ? (
              access.admin || access.participant?.role === 'support_agent'
                ? 'pending'
                : 'open'
            )
          : access.conversation.status,
      })
      .where(eq(messagingConversations.id, conversationId));

    return message;
  }

  async markRead(userId: string, conversationId: string) {
    const access = await this.getAccessibleConversation(
      userId,
      conversationId,
    );

    if (
      !access.participant &&
      access.admin &&
      access.conversation.type === 'support'
    ) {
      await this.database.db
        .insert(messagingConversationParticipants)
        .values({
          conversationId,
          userId,
          role: 'support_agent',
        })
        .onConflictDoNothing();
    }

    await this.database.db
      .update(messagingConversationParticipants)
      .set({ lastReadAt: new Date() })
      .where(
        and(
          eq(messagingConversationParticipants.conversationId, conversationId),
          eq(messagingConversationParticipants.userId, userId),
        ),
      );

    return { success: true };
  }

  async updateStatus(
    adminUserId: string,
    conversationId: string,
    input: UpdateStatusInput,
  ) {
    await this.permissions.requirePermission(
      adminUserId,
      'messaging.support.manage',
    );

    const [conversation] = await this.database.db
      .select()
      .from(messagingConversations)
      .where(
        and(
          eq(messagingConversations.id, conversationId),
          eq(messagingConversations.type, 'support'),
        ),
      )
      .limit(1);

    if (!conversation) {
      throw new NotFoundException('Support conversation not found.');
    }

    const [updated] = await this.database.db
      .update(messagingConversations)
      .set({
        status: input.status,
        updatedAt: new Date(),
      })
      .where(eq(messagingConversations.id, conversationId))
      .returning();

    return updated;
  }
}