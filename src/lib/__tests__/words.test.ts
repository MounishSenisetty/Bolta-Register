import { describe, expect, it } from 'vitest';
import { husbandSaid, matchHusband, matchName } from '../match';
import { parseYesNo } from '../yesno';
import { buildBriefing, buildReadBack, savedPhrase } from '../phrases';
import { seedBeneficiaries } from '../seed';
import { emptyDraft } from '../types';

const today = '2026-11-28';
const people = seedBeneficiaries(today);
const byId = (id: string) => people.find((b) => b.id === id)!;

describe('matchName', () => {
  it('two Sunitas need disambiguation, also when misspelt', () => {
    expect(matchName('Sunita Devi', people)).toEqual({ kind: 'many', ids: ['b1', 'b2'] });
    expect(matchName('Suneeta', people)).toEqual({ kind: 'many', ids: ['b1', 'b2'] });
    expect(matchName('सुनीता देवी के घर', people)).toEqual({ kind: 'many', ids: ['b1', 'b2'] });
  });
  it('matches a single person, ignoring devi/ji/kumari', () => {
    expect(matchName('Pooja ji', people)).toEqual({ kind: 'one', id: 'b5' });
    expect(matchName('Rekha', people)).toEqual({ kind: 'one', id: 'b3' });
    expect(matchName('Anita', people)).toEqual({ kind: 'one', id: 'b6' }); // exact beats fuzzy "Sunita"
  });
  it('"Rekha ke bachche" means the child of Rekha', () => {
    expect(matchName('Rekha ke bachche', people)).toEqual({ kind: 'one', id: 'b4' });
    expect(matchName('Rekha ka baccha', people)).toEqual({ kind: 'one', id: 'b4' });
    expect(matchName('रेखा का बच्चा', people)).toEqual({ kind: 'one', id: 'b4' });
  });
  it('no match', () => {
    expect(matchName('Kamla', people)).toEqual({ kind: 'none' });
  });
  it('two Sunitas, but she already said the husband: pick that one without asking', () => {
    expect(matchName('Sunita Devi', people, 'Mohan Lal wali Sunita Devi ke ghar gayi')).toEqual({ kind: 'one', id: 'b2' });
    expect(matchName('Sunita Devi', people, 'Ram Prasad ki patni Sunita, BP 150 by 100')).toEqual({ kind: 'one', id: 'b1' });
    expect(matchName('सुनीता देवी', people, 'मोहन लाल वाली सुनीता के घर गई')).toEqual({ kind: 'one', id: 'b2' });
    expect(matchName('Sunita Devi', people, 'Mohan Laal wali Sunita')).toEqual({ kind: 'one', id: 'b2' }); // small spelling slip
  });
  it('still asks when no husband, only part of a name, or both husbands are in the utterance', () => {
    const both = { kind: 'many', ids: ['b1', 'b2'] };
    expect(matchName('Sunita Devi', people, 'Sunita Devi ke ghar gayi, BP 150 by 100')).toEqual(both);
    expect(matchName('Sunita Devi', people, 'Mohan wali Sunita')).toEqual(both); // "Mohan Lal" needs both words
    expect(matchName('Sunita Devi', people, 'Ram Prasad aur Mohan Lal dono ki Sunita')).toEqual(both);
    expect(matchName('Sunita Devi', people)).toEqual(both); // no utterance given
    expect(husbandSaid('Rajesh wali', [byId('b1'), byId('b2')])).toBeNull();
  });
  it('husband reply picks the right Sunita', () => {
    const two = [byId('b1'), byId('b2')];
    expect(matchHusband('Ram Prasad wali', two)).toBe('b1');
    expect(matchHusband('mohan wali', two)).toBe('b2');
    expect(matchHusband('राम प्रसाद वाली', two)).toBe('b1');
    expect(matchHusband('pata nahi', two)).toBeNull();
    expect(matchHusband('रामप्रसाद वाली', two)).toBe('b1');
    expect(matchHusband('RamPrasad', two)).toBe('b1');
  });
});

describe('parseYesNo', () => {
  it.each(['haan', 'ha', 'haa', 'han', 'sahi hai', 'theek', 'thik', 'ok', 'okay', 'yes', 'हाँ', 'हां', 'सही है', 'ठीक', 'ओके', 'यस', 'जी हाँ', 'हां जी'])('yes: %s', (t) => {
    expect(parseYesNo(t)).toEqual({ kind: 'yes' });
  });
  it.each(['nahi', 'nahin', 'nai', 'galat', 'no', 'badlo', 'नहीं', 'गलत', 'बदलो', 'nahi ji', 'theek nahi hai'])('no: %s', (t) => {
    expect(parseYesNo(t)).toEqual({ kind: 'no' });
  });
  it('"nahi, BP 140 by 90" is a correction', () => {
    expect(parseYesNo('nahi, BP 140 by 90')).toEqual({ kind: 'correction', text: 'nahi, BP 140 by 90' });
  });
  it('unknown', () => {
    expect(parseYesNo('kal aana')).toEqual({ kind: 'unknown' });
  });
});

describe('phrases', () => {
  it('read-back uses ordinal month and "150 बाई 100"', () => {
    const p = buildReadBack({ ...emptyDraft(), beneficiary_name: 'Sunita Devi', pregnancy_month: 7, bp_systolic: 150,
      bp_diastolic: 100, hb: 9, symptoms: ['swelling_feet'] }, 'सुनीता देवी');
    expect(p.speak).toBe('सुनीता देवी, सातवाँ महीना, BP 150 बाई 100, Hb 9, पैरों में सूजन। सही है?');
    expect(p.show).toContain('7th month');
  });
  it('briefing lists what is due today', () => {
    const p = buildBriefing(people, today);
    expect(p.speak.startsWith('आज तीन काम हैं: ')).toBe(true);
    for (const t of ['रेखा के बच्चे का टीका', 'सुनीता का फॉलो-अप', 'पूजा का रजिस्ट्रेशन']) expect(p.speak).toContain(t);
    expect(buildBriefing([], today).speak).toBe('आज कोई काम बाकी नहीं।');
  });
  it('saved phrase speaks the next date in Hindi', () => {
    expect(savedPhrase('2026-12-28').speak).toBe('रिकॉर्ड सेव हो गया। अगली जाँच 28 दिसंबर को।');
  });
});

describe('dueWhen', () => {
  it('says today / late / later the way she would', async () => {
    const { dueWhen } = await import('../phrases');
    expect(dueWhen('2026-11-28', today)).toMatchObject({ hi: 'आज', late: false });
    expect(dueWhen('2026-11-26', today)).toMatchObject({ hi: '2 दिन देर', en: '2 days late', late: true });
    expect(dueWhen('2026-11-29', today)).toMatchObject({ hi: 'कल', en: 'Tomorrow' });
    expect(dueWhen('2026-12-08', today)).toMatchObject({ hi: '10 दिन बाद' });
  });
});

describe('English mode', () => {
  it('speaks and shows English, keeps Hindi underneath', async () => {
    const { setLanguage, buildReadBack, sayText, subText, pri, sec, UI, P } = await import('../phrases');
    setLanguage('en');
    try {
      const p = buildReadBack({ ...emptyDraft(), beneficiary_name: 'Sunita Devi', pregnancy_month: 7, bp_systolic: 150, bp_diastolic: 100, hb: 9 }, 'सुनीता देवी');
      expect(sayText(p)).toBe('Sunita Devi, 7th month, BP 150 over 100, Hb 9. Is this correct?');
      expect(subText(p)).toContain('सातवाँ महीना');
      expect([pri(UI.speak), sec(UI.speak)]).toEqual(['Speak', 'बोलिए']);
      expect(sayText(P.askVisit)).toBe('Whose home did you visit today? Please tell me.');
      expect(sayText(buildBriefing(people, today))).toBe("You have 3 tasks today: Sunita: ANC follow-up, Rekha's baby: OPV 1, Penta 1, Rota 1, fIPV 1, PCV 1, Pooja: New registration.");
    } finally {
      setLanguage('hi');
    }
  });
});
