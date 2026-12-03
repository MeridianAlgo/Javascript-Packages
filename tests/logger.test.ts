import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { ConsoleLogger, StructuredLogger, NoOpLogger } from '../src/utils/logger';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('ConsoleLogger', () => {
  it('routes levels to the matching console method and filters below minLevel', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const logger = new ConsoleLogger('info', false);

    logger.debug('hidden');
    logger.info('hello', { a: 1 });
    logger.warn('careful');
    logger.error('broken', new Error('boom'));

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('[INFO] hello {"a":1}');
    expect(warn).toHaveBeenCalledWith('[WARN] careful');
    expect(String(error.mock.calls[0][0])).toContain('[ERROR] broken {"error":"boom"');
  });

  it('prefixes an ISO timestamp by default and logs debug when asked', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    new ConsoleLogger('debug').debug('trace me');
    expect(String(log.mock.calls[0][0])).toMatch(/^\[\d{4}-\d{2}-\d{2}T[^\]]+\] \[DEBUG\] trace me$/);
  });

  it('suppresses everything below error when minLevel is error', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const logger = new ConsoleLogger('error');
    logger.info('x');
    logger.warn('y');
    expect(log).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('StructuredLogger', () => {
  it('records entries with a trace id', () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const logger = new StructuredLogger('debug', 'trace-1');
    logger.debug('a');
    logger.info('b', { k: 'v' });
    const err = new Error('bad');
    logger.error('c', err);

    const entries = logger.getEntries();
    expect(entries.map((e) => e.level)).toEqual(['debug', 'info', 'error']);
    expect(entries.every((e) => e.traceId === 'trace-1')).toBe(true);
    expect(entries[1].meta).toEqual({ k: 'v' });
    expect(entries[2].error).toBe(err);
    expect(logger.getTraceId()).toBe('trace-1');

    logger.clear();
    expect(logger.getEntries()).toEqual([]);
  });

  it('generates a trace id and respects minLevel', () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const logger = new StructuredLogger('warn');
    logger.info('dropped');
    logger.warn('kept');
    expect(logger.getEntries()).toHaveLength(1);
    expect(logger.getTraceId()).toMatch(/^\d+-[a-z0-9]+$/);
  });

  it('returns a copy of its entries', () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const logger = new StructuredLogger();
    logger.info('one');
    logger.getEntries().pop();
    expect(logger.getEntries()).toHaveLength(1);
  });
});

describe('NoOpLogger', () => {
  it('does nothing', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const logger = new NoOpLogger();
    logger.debug();
    logger.info();
    logger.warn();
    logger.error();
    expect(log).not.toHaveBeenCalled();
  });
});
