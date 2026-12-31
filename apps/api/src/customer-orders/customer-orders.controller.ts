import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { CustomerOrderProofsService } from './customer-order-proofs.service.js';
import { CustomerOrderQueriesService } from './customer-order-queries.service.js';
import { CustomerOrderWorkflowService } from './customer-order-workflow.service.js';
import { CustomerOrdersService } from './customer-orders.service.js';

interface CreateCustomerOrderProofUploadInput {
  mimeType: string;
  fileSize: number;
}

interface CreateCustomerOrderInput {
  shopSlug: string;
  idempotencyKey: string;
  items: Array<{
    productVariantId: string;
    countryId: string;
    quantity: number;
  }>;
  paymentMethod: 'bank_transfer' | 'usdt';
  proofStoragePath: string;
  delivery: {
    recipientName: string;
    recipientPhone: string;
    countryId: string;
    streetAddress: string;
    addressLine2?: string | null;
    city: string;
    stateProvince?: string | null;
    postalCode?: string | null;
    deliveryInstructions?: string | null;
  };
}

interface ReviewCustomerOrderPaymentInput {
  decision: 'approve' | 'reject';
  reason?: string;
}

@Controller('customer-orders')
export class CustomerOrdersController {
  constructor(
    private readonly customerOrdersService: CustomerOrdersService,
    private readonly customerOrderProofsService: CustomerOrderProofsService,
    private readonly customerOrderWorkflowService: CustomerOrderWorkflowService,
    private readonly customerOrderQueriesService: CustomerOrderQueriesService,
  ) {}

  @Post()
  createOrder(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateCustomerOrderInput,
  ) {
    return this.customerOrdersService.createOrder(request.user.id, body);
  }

  @Post('payments/proof-upload')
  createPaymentProofUpload(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateCustomerOrderProofUploadInput,
  ) {
    return this.customerOrderProofsService.createCustomerUploadUrl(
      request.user.id,
      body,
    );
  }

  @Get('my-orders')
  listMyOrders(@Req() request: AuthenticatedRequest) {
    return this.customerOrderQueriesService.listCustomerOrders(
      request.user.id,
    );
  }

  @Get('reseller/my-orders')
  listResellerOrders(@Req() request: AuthenticatedRequest) {
    return this.customerOrderQueriesService.listResellerOrders(
      request.user.id,
    );
  }

  @Get('admin')
  listAdminOrders(@Req() request: AuthenticatedRequest) {
    return this.customerOrderQueriesService.listAdminOrders(
      request.user.id,
    );
  }

  @Get('admin/:orderId/proof')
  getAdminPaymentProof(
    @Req() request: AuthenticatedRequest,
    @Param('orderId') orderId: string,
  ) {
    return this.customerOrderProofsService.createAdminProofUrl(
      request.user.id,
      orderId,
    );
  }

  @Post('admin/:orderId/payment-review')
  reviewPayment(
    @Req() request: AuthenticatedRequest,
    @Param('orderId') orderId: string,
    @Body() body: ReviewCustomerOrderPaymentInput,
  ) {
    return this.customerOrderWorkflowService.reviewPayment(
      request.user.id,
      orderId,
      body,
    );
  }

  @Post('admin/:orderId/mark-delivered')
  markDeliveredByAdmin(
    @Req() request: AuthenticatedRequest,
    @Param('orderId') orderId: string,
  ) {
    return this.customerOrderWorkflowService.markDeliveredByAdmin(
      request.user.id,
      orderId,
    );
  }

  @Post(':orderId/confirm-delivery')
  confirmDelivery(
    @Req() request: AuthenticatedRequest,
    @Param('orderId') orderId: string,
  ) {
    return this.customerOrderWorkflowService.confirmDelivery(
      request.user.id,
      orderId,
    );
  }
}