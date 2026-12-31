
import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Body,
  Req,
  UploadedFile,
  UseInterceptors,
  StreamableFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { CatalogueImportService } from './catalogue-import.service.js';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Controller('admin/catalogue/import')
export class CatalogueImportController {
  constructor(
    private readonly importService: CatalogueImportService,
  ) {}

  @Get('template')
  async downloadTemplate(
    @Req() request: AuthenticatedRequest,
  ) {
    const buffer = await this.importService.generateTemplate(
      request.user.id,
    );

    return new StreamableFile(buffer, {
      type: XLSX_MIME,
      disposition:
        'attachment; filename="merc aloop-catalogue-import-template.xlsx"',
    });
  }

  @Post('preview')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_request, file, callback) => {
        if (!file.originalname.toLowerCase().endsWith('.xlsx')) {
          callback(
            new BadRequestException('Only .xlsx files are accepted.'),
            false,
          );
          return;
        }

        callback(null, true);
      },
    }),
  )
  preview(
    @Req() request: AuthenticatedRequest,
    @UploadedFile()
    file?: {
      buffer: Buffer;
      originalname: string;
      mimetype: string;
    },
  ) {
    if (!file?.buffer) {
      throw new BadRequestException('Please select an Excel .xlsx file.');
    }

    return this.importService.previewFile(
      request.user.id,
      file.buffer,
    );
  }

  @Post('preview-rows')
  previewRows(
    @Req() request: AuthenticatedRequest,
    @Body() body: { rows?: unknown[] },
  ) {
    if (!Array.isArray(body?.rows)) {
      throw new BadRequestException(
        'Discovery rows are required.',
      );
    }

    return this.importService.previewRows(
      request.user.id,
      body.rows,
    );
  }

  @Post('confirm')
  confirm(
    @Req() request: AuthenticatedRequest,
    @Body() body: { rows?: unknown[] },
  ) {
    if (!Array.isArray(body?.rows)) {
      throw new BadRequestException(
        'The validated preview rows are required.',
      );
    }

    return this.importService.confirmImport(
      request.user.id,
      body.rows,
    );
  }
}
