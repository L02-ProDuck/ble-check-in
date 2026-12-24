import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SessionsService } from './sessions.service';
import { PrismaService } from '../prisma/prisma.service';

describe('SessionsService', () => {
  let service: SessionsService;
  let prisma: {
    clubSession: {
      create: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    checkInRecord: {
      findMany: jest.Mock;
      createMany: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      clubSession: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      checkInRecord: {
        findMany: jest.fn(),
        createMany: jest.fn(),
      },
    };
    service = new SessionsService(prisma as unknown as PrismaService);
  });

  it('creates a session with default major=0, minor=0, minRssiThreshold=-80 when omitted', async () => {
    prisma.clubSession.create.mockImplementation(async ({ data }) => ({
      id: 'sess-1',
      ...data,
    }));

    const result = await service.create({
      title: 'Sinh hoạt CLB IT',
      clubCode: 'CLUB_IT',
      beaconUuid: ' 0000a1b2-0000-1000-8000-00805f9b34fb ',
    });

    expect(prisma.clubSession.create).toHaveBeenCalledTimes(1);
    const createdData = prisma.clubSession.create.mock.calls[0][0].data;
    expect(createdData.beaconUuid).toBe('0000a1b2-0000-1000-8000-00805f9b34fb');
    expect(createdData.major).toBe(0);
    expect(createdData.minor).toBe(0);
    expect(createdData.minRssiThreshold).toBe(-80);
    expect(createdData.status).toBe('ACTIVE');
    expect(createdData.endTime.getTime()).toBeGreaterThan(createdData.startTime.getTime());
    expect(result.id).toBe('sess-1');
  });

  it('preserves explicit major, minor, minRssiThreshold, and secretToken', async () => {
    const now = Date.now();
    prisma.clubSession.create.mockImplementation(async ({ data }) => ({
      id: 'sess-2',
      ...data,
    }));

    await service.create({
      title: 'Workshop BLE',
      clubCode: 'CLUB_IOT',
      startTime: new Date(now - 60_000).toISOString(),
      endTime: new Date(now + 3600_000).toISOString(),
      beaconUuid: 'FDA50693-A4E2-4FB1-AFCF-C6EB07647825',
      major: 100,
      minor: 2,
      minRssiThreshold: -70,
      secretToken: 'PIN-999',
    });

    const createdData = prisma.clubSession.create.mock.calls[0][0].data;
    expect(createdData.major).toBe(100);
    expect(createdData.minor).toBe(2);
    expect(createdData.minRssiThreshold).toBe(-70);
    expect(createdData.secretToken).toBe('PIN-999');
  });

  it('filters sessions by clubCode and status in findAll', async () => {
    prisma.clubSession.findMany.mockResolvedValue([{ id: 's1' }]);

    const res = await service.findAll({ clubCode: 'CLUB_IT', status: 'ACTIVE' });

    expect(res).toHaveLength(1);
    expect(prisma.clubSession.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { clubCode: 'CLUB_IT', status: 'ACTIVE' },
      }),
    );
  });

  it('throws NotFoundException when findOne does not find session', async () => {
    prisma.clubSession.findUnique.mockResolvedValue(null);

    await expect(service.findOne('missing-id')).rejects.toThrow(NotFoundException);
  });

  it('updates session status when session exists', async () => {
    prisma.clubSession.findUnique.mockResolvedValue({ id: 'sess-1', status: 'ACTIVE' });
    prisma.clubSession.update.mockResolvedValue({ id: 'sess-1', status: 'CLOSED' });

    const updated = await service.updateStatus('sess-1', 'CLOSED');

    expect(updated.status).toBe('CLOSED');
    expect(prisma.clubSession.update).toHaveBeenCalledWith({
      where: { id: 'sess-1' },
      data: { status: 'CLOSED' },
    });
  });

  it('returns attendees summary for an existing session', async () => {
    prisma.clubSession.findUnique.mockResolvedValue({
      id: 'sess-1',
      title: 'Buổi 1',
      clubCode: 'CLUB_IT',
      status: 'ACTIVE',
    });
    prisma.checkInRecord.findMany.mockResolvedValue([
      { id: 'r1', studentId: '21120001', studentName: 'Nguyễn Văn An', scannedRssi: -65 },
    ]);

    const result = await service.getAttendees('sess-1');

    expect(result.totalAttendees).toBe(1);
    expect(result.session.id).toBe('sess-1');
    expect(result.attendees[0].studentId).toBe('21120001');
  });

  it('deletes an existing session', async () => {
    prisma.clubSession.findUnique.mockResolvedValue({ id: 'sess-1' });
    prisma.clubSession.delete.mockResolvedValue({ id: 'sess-1' });

    const deleted = await service.remove('sess-1');
    expect(deleted.id).toBe('sess-1');
  });

  it('rejects endTime <= startTime when both surround now is impossible? Auto-adjusts stale demo window', async () => {
    prisma.clubSession.create.mockImplementation(async ({ data }) => ({ id: 'sess-3', ...data }));
    // Past window should be auto-adjusted to active window for Swagger demo convenience
    const res = await service.create({
      title: 'Demo Swagger',
      clubCode: 'CLUB_IT',
      startTime: '2020-01-01T00:00:00.000Z',
      endTime: '2020-01-01T01:00:00.000Z',
      beaconUuid: 'FDA50693-A4E2-4FB1-AFCF-C6EB07647825',
    });
    expect(res.endTime.getTime()).toBeGreaterThan(Date.now());
  });
});
