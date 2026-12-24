import { Module } from '@nestjs/common';
import { FamiliesController } from './families.controller';
import { FamiliesService } from './families.service';
import { StudentsController } from './students.controller';
import { StudentsService } from './students.service';

@Module({
  controllers: [StudentsController, FamiliesController],
  providers: [StudentsService, FamiliesService],
  exports: [StudentsService, FamiliesService],
})
export class StudentsModule {}
