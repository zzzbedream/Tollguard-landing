import { startAll } from '../../src/lib/motion/start-all';

/** A setup that logs its start and returns a cleanup that logs its stop (or throws, if asked). */
function tracked(name: string, log: string[], cleanupError?: Error) {
  return () => {
    log.push(`start ${name}`);
    return () => {
      log.push(`stop ${name}`);
      if (cleanupError) throw cleanupError;
    };
  };
}

describe('startAll', () => {
  it('starts every setup in order and stops them newest first', () => {
    const log: string[] = [];

    const stop = startAll([tracked('a', log), tracked('b', log), tracked('c', log)]);
    stop();

    expect(log).toEqual(['start a', 'start b', 'start c', 'stop c', 'stop b', 'stop a']);
  });

  it('accepts setups that have nothing to clean up', () => {
    const log: string[] = [];

    const stop = startAll([tracked('a', log), () => undefined, tracked('c', log)]);
    stop();

    expect(log).toEqual(['start a', 'start c', 'stop c', 'stop a']);
  });

  it('rolls back the setups already started and rethrows when one fails', () => {
    const log: string[] = [];
    const failure = new Error('split failed');
    const never = vi.fn();

    const start = () =>
      startAll([
        tracked('a', log),
        tracked('b', log),
        () => {
          throw failure;
        },
        never,
      ]);

    expect(start).toThrow(failure);
    expect(log).toEqual(['start a', 'start b', 'stop b', 'stop a']);
    expect(never).not.toHaveBeenCalled();
  });

  it('keeps the setup error first when a rollback cleanup also fails', () => {
    const log: string[] = [];
    const failure = new Error('split failed');
    const leak = new Error('kill failed');

    let thrown: unknown;
    try {
      startAll([
        tracked('a', log),
        tracked('b', log, leak),
        () => {
          throw failure;
        },
      ]);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(AggregateError);
    expect((thrown as AggregateError).errors).toEqual([failure, leak]);
    expect(log).toEqual(['start a', 'start b', 'stop b', 'stop a']);
  });

  // GSAP calls the cleanup from inside its own revert: a throw there would skip the rest of it
  // (its media-query listeners stay attached), so a failed cleanup is logged, never thrown.
  it('stops every module even when one cleanup throws, and logs the failure', () => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => {});
    const log: string[] = [];
    const leak = new Error('kill failed');

    const stop = startAll([tracked('a', log), tracked('b', log, leak), tracked('c', log)]);

    expect(stop).not.toThrow();
    expect(log).toEqual(['start a', 'start b', 'start c', 'stop c', 'stop b', 'stop a']);
    expect(report).toHaveBeenCalledOnce();
    expect(report).toHaveBeenCalledWith(expect.any(String), leak);
  });

  it('logs every failed cleanup together', () => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => {});
    const log: string[] = [];
    const first = new Error('first');
    const second = new Error('second');

    startAll([tracked('a', log, first), tracked('b', log, second)])();

    const logged = report.mock.calls[0]?.[1];
    expect(logged).toBeInstanceOf(AggregateError);
    expect((logged as AggregateError).errors).toEqual([second, first]);
  });

  it('logs nothing when every module stops cleanly', () => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => {});

    startAll([tracked('a', [])])();

    expect(report).not.toHaveBeenCalled();
  });
});
