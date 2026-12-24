import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { CheckInService } from './check-in.service';
import { PrismaService } from '../prisma/prisma.service';

describe('CheckInService', () => {
  let service: CheckInService;
  let prisma: {
    clubSession: { findUnique: jest.Mock };
    checkInRecord: {
      findUnique: jest.Mock;
      create: jest.Mock;
      findMany: jest.Mock;
      delete: jest.Mock;
    };
  };

  const activeSession = () => {
    const now = Date.now();
    return {
      id: 'sess-1',
      title: 'Sinh hoạt CLB IT',
      clubCode: 'CLUB_IT',
      status: 'ACTIVE',
      startTime: new Date(now - 10 * 60_000),
      endTime: new Date(now + 60 * 60_000),
      beaconUuid: '0000a3f2-0000-1000-8000-00805f9b34fb',
      major: 0,
      minor: 0,
      minRssiThreshold: -80,
      secretToken: null as string | null,
    };
  };

  beforeEach(() => {
    prisma = {
      clubSession: { findUnique: jest.fn() },
      checkInRecord: {
        findUnique: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        delete: jest.fn(),
      },
    };
    service = new CheckInService(prisma as unknown as PrismaService);
  });

  it('verifies BLE proximity and estimates distance on valid check-in', async () => {
    prisma.clubSession.findUnique.mockResolvedValue(activeSession());
    prisma.checkInRecord.findUnique.mockResolvedValue(null);
    prisma.checkInRecord.create.mockImplementation(async ({ data }) => ({
      id: 'rec-1',
      checkInTime: new Date(),
      ...data,
    }));

    const res = await service.processCheckIn({
      sessionId: 'sess-1',
      studentId: '2310856',
      studentName: 'Trần Anh Hào',
      deviceId: 'Pixel 8',
      method: 'ble',
      beaconData: {
        uuid: '0000A3F2-0000-1000-8000-00805F9B34FB',
        rssi: -65,
        txPower: -59,
      },
    });

    expect(res.data.status).toBe('SUCCESS');
    expect(res.data.bleVerification.proximityStatus).toBe('VERIFIED_NEARBY');
    expect(res.data.bleVerification.rssi).toBe(-65);
    // 10^((-59 - (-65)) / 20) = 10^0.3 ≈ 2.00m
    expect(res.data.bleVerification.distanceEstimatedMeters).toBeCloseTo(2.0, 1);
  });

  it('rejects BLE check-in with structured TOO_FAR code when RSSI is below threshold', async () => {
    prisma.clubSession.findUnique.mockResolvedValue(activeSession());

    try {
      await service.processCheckIn({
        sessionId: 'sess-1',
        studentId: '2310856',
        studentName: 'Trần Anh Hào',
        beaconData: {
          uuid: '0000a3f2-0000-1000-8000-00805f9b34fb',
          rssi: -92,
        },
      });
      fail('Expected BadRequestException');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      const body = (err as BadRequestException).getResponse() as Record<string, unknown>;
      expect(body.code).toBe('TOO_FAR');
      expect(body.rssi).toBe(-92);
      expect(body.minRssiThreshold).toBe(-80);
    }
  });

  it('rejects duplicate check-in with ConflictException (409)', async () => {
    prisma.clubSession.findUnique.mockResolvedValue(activeSession());
    prisma.checkInRecord.findUnique.mockResolvedValue({
      id: 'rec-existing',
      studentId: '2310856',
      studentName: 'Trần Anh Hào',
      checkInTime: new Date(),
    });

    await expect(
      service.processCheckIn({
        sessionId: 'sess-1',
        studentId: '2310856',
        studentName: 'Trần Anh Hào',
        beaconData: {
          uuid: '0000a3f2-0000-1000-8000-00805f9b34fb',
          rssi: -65,
        },
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects check-in when session is CLOSED with SESSION_CLOSED code', async () => {
    prisma.clubSession.findUnique.mockResolvedValue({
      ...activeSession(),
      status: 'CLOSED',
    });

    try {
      await service.processCheckIn({
        sessionId: 'sess-1',
        studentId: '2310856',
        studentName: 'Trần Anh Hào',
        beaconData: {
          uuid: '0000a3f2-0000-1000-8000-00805f9b34fb',
          rssi: -65,
        },
      });
      fail('Expected BadRequestException');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      const body = (err as BadRequestException).getResponse() as Record<string, unknown>;
      expect(body.code).toBe('SESSION_CLOSED');
    }
  });

  it('rejects check-in when BLE UUID does not match with UUID_MISMATCH code', async () => {
    prisma.clubSession.findUnique.mockResolvedValue(activeSession());

    try {
      await service.processCheckIn({
        sessionId: 'sess-1',
        studentId: '2310856',
        studentName: 'Trần Anh Hào',
        beaconData: {
          uuid: '0000ffff-0000-1000-8000-00805f9b34fb',
          rssi: -65,
        },
      });
      fail('Expected BadRequestException');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      const body = (err as BadRequestException).getResponse() as Record<string, unknown>;
      expect(body.code).toBe('UUID_MISMATCH');
    }
  });

  it('rejects BLE check-in when secretToken is required and wrong', async () => {
    prisma.clubSession.findUnique.mockResolvedValue({
      ...activeSession(),
      secretToken: 'SEC-8899',
    });

    await expect(
      service.processCheckIn({
        sessionId: 'sess-1',
        studentId: '2310856',
        studentName: 'Trần Anh Hào',
        secretToken: 'WRONG',
        beaconData: {
          uuid: '0000a3f2-0000-1000-8000-00805f9b34fb',
          rssi: -65,
        },
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('allows QR fallback check-in without beaconData', async () => {
    prisma.clubSession.findUnique.mockResolvedValue(activeSession());
    prisma.checkInRecord.findUnique.mockResolvedValue(null);
    prisma.checkInRecord.create.mockImplementation(async ({ data }) => ({
      id: 'rec-qr',
      checkInTime: new Date(),
      ...data,
    }));

    const res = await service.processCheckIn({
      sessionId: 'sess-1',
      studentId: '2312716',
      studentName: 'Tào Nguyễn Tâm Phúc',
      method: 'qr',
    });

    expect(res.data.method).toBe('qr');
    expect(res.data.bleVerification.proximityStatus).toBe('VERIFIED_QR');
    expect(res.data.bleVerification.distanceEstimatedMeters).toBeNull();
  });

  it('allows manual check-in by organizer without beaconData', async () => {
    prisma.clubSession.findUnique.mockResolvedValue(activeSession());
    prisma.checkInRecord.findUnique.mockResolvedValue(null);
    prisma.checkInRecord.create.mockImplementation(async ({ data }) => ({
      id: 'rec-manual',
      checkInTime: new Date(),
      ...data,
    }));

    const res = await service.processCheckIn({
      sessionId: 'sess-1',
      studentId: '2312658',
      studentName: 'Nguyễn Miên Phú',
      method: 'manual',
    });

    expect(res.data.method).toBe('manual');
    expect(res.data.bleVerification.proximityStatus).toBe('VERIFIED_MANUAL');
  });

  it('throws NotFoundException when session does not exist', async () => {
    prisma.clubSession.findUnique.mockResolvedValue(null);

    await expect(
      service.processCheckIn({
        sessionId: 'unknown',
        studentId: '2310856',
        studentName: 'Trần Anh Hào',
        method: 'qr',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('returns student attendance history', async () => {
    prisma.checkInRecord.findMany.mockResolvedValue([{ id: 'r1' }, { id: 'r2' }]);
    const res = await service.getHistoryByStudent(' 2310856 ');
    expect(res.studentId).toBe('2310856');
    expect(res.totalCheckIns).toBe(2);
  });
});
