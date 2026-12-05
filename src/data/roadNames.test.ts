import { describe, expect, it } from 'vitest';
import { roadLabel, romanizeRoadName } from './roadNames';

describe('romanizeRoadName', () => {
  it('romanises a ถนน (road) name with a Road suffix', () => {
    expect(romanizeRoadName('ถนนราชวิถี')).toBe('Ratchawithi Road');
    expect(romanizeRoadName('ถนนจันทน์')).toBe('Chan Road');
    expect(romanizeRoadName('ถนนสวนพลู')).toBe('Suan Phlu Road');
  });

  it('romanises a ซอย (soi) name with a Soi prefix and number', () => {
    expect(romanizeRoadName('ซอยจันทน์ 53')).toBe('Soi Chan 53');
    expect(romanizeRoadName('ซอยสุขุมวิท 42 (ซอยกล้วยน้ำไท)')).toBe(
      'Soi Sukhumvit 42 (Soi Kluai Nam Thai)',
    );
  });

  it('romanises a parenthetical road alias without a trailing Road', () => {
    expect(romanizeRoadName('ถนนปรีดี พนมยงค์ (ถนนสุขุมวิท 71)')).toBe(
      'Pridi Banomyong Road (Sukhumvit 71)',
    );
  });

  it('keeps soi fractions and Yaek branches', () => {
    expect(romanizeRoadName('จันทน์ 18/7 แยก 6')).toBe('Chan 18/7 Yaek 6');
  });

  it('romanises ตรอก (trok) and directional suffixes', () => {
    expect(romanizeRoadName('ตรอกซุง')).toBe('Trok Sung');
    expect(romanizeRoadName('ถนนสาทรเหนือ')).toBe('Sathon Nuea Road');
    expect(romanizeRoadName('ถนนสาทรใต้')).toBe('Sathon Tai Road');
  });

  it('converts Thai digits and a non-breaking number position', () => {
    expect(romanizeRoadName('ซอยสุขุมวิท ๑๒')).toBe('Soi Sukhumvit 12');
    expect(romanizeRoadName('สุขุมวิท49/10 (ปลุกมิตร)')).toBe('Sukhumvit 49/10 (Pluk Mit)');
  });

  it('returns null for an unknown base name instead of guessing', () => {
    expect(romanizeRoadName('ซอยข้างโรงเรียนโสตศึกษา')).toBeNull();
    expect(romanizeRoadName('ถนนเชื่อมถนนพหลโยธินกับถนนวิภาวดีรังสิต (ซอยกาญจนคม)')).toBeNull();
  });
});

describe('roadLabel', () => {
  it('returns already-English names unchanged', () => {
    expect(roadLabel({ name: 'Ratchawithi Road' })).toBe('Ratchawithi Road');
  });

  it('translates a Thai name when the base name is known', () => {
    expect(roadLabel({ name: 'ถนนราชวิถี' })).toBe('Ratchawithi Road');
  });

  it('falls back to the Thai original when the base name is unknown', () => {
    expect(roadLabel({ name: 'ซอยข้างโรงเรียนโสตศึกษา' })).toBe('ซอยข้างโรงเรียนโสตศึกษา');
  });
});
