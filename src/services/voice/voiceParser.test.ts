import { describe, expect, it } from 'vitest';
import { parseVoiceTranscript } from './voiceParser';

describe('voiceParser', () => {
  it('parses lending entry with party and due date', () => {
    const res = parseVoiceTranscript('Gave 5000 to Ramesh tomorrow via UPI', '2026-12-21');
    expect(res.type).toBe('gave');
    expect(res.amount).toBe(5000);
    expect(res.partyName).toBe('Ramesh');
    expect(res.dueDate).toBe('2026-12-22');
    expect(res.paymentMode).toBe('upi');
  });

  it('parses amount received entry', () => {
    const res = parseVoiceTranscript('Received 2000 from Suresh', '2026-12-21');
    expect(res.type).toBe('got');
    expect(res.amount).toBe(2000);
    expect(res.partyName).toBe('Suresh');
  });

  it('parses expense entry with category', () => {
    const res = parseVoiceTranscript('Spent 350 on office tea by cash', '2026-12-21');
    expect(res.type).toBe('expense');
    expect(res.amount).toBe(350);
    expect(res.category).toBe('food');
    expect(res.paymentMode).toBe('cash');
  });
});
