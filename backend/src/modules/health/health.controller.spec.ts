import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(() => {
    controller = new HealthController();
  });

  it('should return service ok status with UTC ISO timestamp', () => {
    const result = controller.check();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('taekwondo-backend');
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });
});
