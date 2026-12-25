import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestAuth } from '../../common/types/auth.types';
import { SubscriptionGuard } from '../tenants/guards/subscription.guard';
import { AssessmentsService } from './assessments.service';
import {
  CreateAssessmentDto, CreateCategoryDto, SaveResultsDto, UpdateAssessmentDto, UpdateCategoryDto,
} from './dto/assessment.dto';

@ApiTags('assessments')
@ApiBearerAuth()
@Controller()
export class AssessmentsController {
  constructor(private readonly assessments: AssessmentsService) {}

  @Get('assessment-categories')
  listCategories(@CurrentUser() auth: RequestAuth, @Query('classGroupId') classGroupId?: string) {
    return this.assessments.listCategories(auth.tenantId, classGroupId);
  }

  @UseGuards(SubscriptionGuard)
  @Post('assessment-categories')
  createCategory(@CurrentUser() auth: RequestAuth, @Body() dto: CreateCategoryDto) {
    return this.assessments.createCategory(auth.tenantId, auth.userId, dto);
  }

  @Patch('assessment-categories/:id')
  updateCategory(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.assessments.updateCategory(auth.tenantId, auth.userId, id, dto);
  }

  @Post('assessment-categories/:id/archive')
  archiveCategory(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.assessments.archiveCategory(auth.tenantId, auth.userId, id);
  }

  @Post('assessment-categories/:id/restore')
  restoreCategory(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.assessments.restoreCategory(auth.tenantId, auth.userId, id);
  }

  @Get('assessments')
  listAssessments(
    @CurrentUser() auth: RequestAuth,
    @Query('categoryId') categoryId?: string,
    @Query('classGroupId') classGroupId?: string,
  ) {
    return this.assessments.listAssessments(auth.tenantId, categoryId, classGroupId);
  }

  @UseGuards(SubscriptionGuard)
  @Post('assessments')
  createAssessment(@CurrentUser() auth: RequestAuth, @Body() dto: CreateAssessmentDto) {
    return this.assessments.createAssessment(auth.tenantId, auth.userId, dto);
  }

  @Patch('assessments/:id')
  updateAssessment(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAssessmentDto,
  ) {
    return this.assessments.updateAssessment(auth.tenantId, auth.userId, id, dto);
  }

  @Post('assessments/:id/archive')
  archiveAssessment(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.assessments.archiveAssessment(auth.tenantId, auth.userId, id);
  }

  @Post('assessments/:id/restore')
  restoreAssessment(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.assessments.restoreAssessment(auth.tenantId, auth.userId, id);
  }

  @Get('assessments/:id/results')
  getResults(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.assessments.getResults(auth.tenantId, id);
  }

  @UseGuards(SubscriptionGuard)
  @Post('assessments/:id/results')
  saveResults(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SaveResultsDto,
  ) {
    return this.assessments.saveResults(auth.tenantId, auth.userId, id, dto);
  }

  @Get('students/:id/assessment-stats')
  studentStats(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.assessments.studentStatistics(auth.tenantId, id);
  }
}
