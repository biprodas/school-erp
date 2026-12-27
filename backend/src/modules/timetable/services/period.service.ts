import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { CreatePeriodDto } from '../dto/create-period.dto';
import { UpdatePeriodDto } from '../dto/update-period.dto';
import { Period } from '../entities/period.entity';
import { PeriodRepository } from '../repositories/period.repository';

@Injectable()
export class PeriodService {
  private readonly logger = new Logger(PeriodService.name);

  constructor(private readonly periodRepo: PeriodRepository) {}

  async findAll(): Promise<Period[]> {
    return this.periodRepo.findFiltered({});
  }

  async findById(id: string): Promise<Period> {
    return this.periodRepo.findByIdOrFail(id);
  }

  async create(dto: CreatePeriodDto): Promise<Period> {
    const existing = await this.periodRepo.findByName(dto.name);
    if (existing) {
      throw new ConflictException({
        message: 'Period name already in use',
        code: 'PERIOD_NAME_TAKEN',
      });
    }

    assertTimes(dto.startTime ?? null, dto.endTime ?? null);
    return this.periodRepo.saveNew({
      name: dto.name,
      startTime: dto.startTime ?? null,
      endTime: dto.endTime ?? null,
      displayOrder: dto.displayOrder ?? 0,
      isActive: dto.isActive ?? true,
    });
  }

  async update(id: string, dto: UpdatePeriodDto): Promise<Period> {
    const period = await this.findById(id);

    if (dto.name && dto.name !== period.name) {
      const conflict = await this.periodRepo.findByName(dto.name);
      if (conflict && conflict.id !== id) {
        throw new ConflictException({
          message: 'Period name already in use',
          code: 'PERIOD_NAME_TAKEN',
        });
      }
    }

    Object.assign(period, dto);
    assertTimes(period.startTime, period.endTime);
    return this.periodRepo.save(period);
  }

  /**
   * Its timetable slots go with it. Refused once attendance was taken by
   * it: those registers are records; switch the period off instead.
   */
  async remove(id: string): Promise<void> {
    await this.findById(id);
    if (await this.periodRepo.hasAttendance(id)) {
      throw new ConflictException({
        message:
          'Attendance was taken by this period; switch it off instead of deleting it',
        code: 'PERIOD_IN_USE',
      });
    }
    await this.periodRepo.deleteById(id);
  }
}

/** Both times are optional; when both are set the period must end later. */
function assertTimes(startTime: string | null, endTime: string | null): void {
  if (startTime && endTime && startTime >= endTime) {
    throw new BadRequestException({
      message: 'A period must end after it starts',
      code: 'INVALID_TIME_RANGE',
    });
  }
}
