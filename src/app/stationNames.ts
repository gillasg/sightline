/**
 * English (official RTGS signage) names for the rail stations in the baked
 * stations.json, which carries Thai names only. Unknown names fall back to Thai.
 */
const EN: Record<string, string> = {
  อนุสาวรีย์ชัยสมรภูมิ: 'Victory Monument', พญาไท: 'Phaya Thai', ราชเทวี: 'Ratchathewi', สยาม: 'Siam',
  เพลินจิต: 'Phloen Chit', นานา: 'Nana', อโศก: 'Asok', พร้อมพงษ์: 'Phrom Phong', ชิดลม: 'Chit Lom',
  กำแพงเพชร: 'Kamphaeng Phet', รัชดาภิเษก: 'Ratchadaphisek', ราชปรารภ: 'Ratchaprarop', ราชปรารถ: 'Ratchaprarop', มักกะสัน: 'Makkasan',
  รามคำแหง: 'Ramkhamhaeng', กรุงธนบุรี: 'Krung Thon Buri', เตาปูน: 'Tao Poon', หมอชิต: 'Mo Chit',
  คลองสาน: 'Khlong San', เจริญนคร: 'Charoen Nakhon', อ่อนนุช: 'On Nut', ทองหล่อ: 'Thong Lo', เอกมัย: 'Ekkamai',
  ราชดำริ: 'Ratchadamri', ศาลาแดง: 'Sala Daeng', สุรศักดิ์: 'Surasak', ช่องนนทรี: 'Chong Nonsi',
  พระโขนง: 'Phra Khanong', กลางบางซื่อ: 'Bang Sue Grand', สนามไชย: 'Sanam Chai', วังบูรพา: 'Wang Burapha',
  หัวลำโพง: 'Hua Lamphong', วัดมังกร: 'Wat Mangkon', วังมังกร: 'Wat Mangkon', บางจาก: 'Bang Chak',
  ปุณณวิถี: 'Punnawithi', วงเวียนใหญ่: 'Wongwian Yai', สะพานตากสิน: 'Saphan Taksin',
  สนามกีฬาแห่งชาติ: 'National Stadium', สิรินธร: 'Sirindhorn', บางพลัด: 'Bang Phlat', บางอ้อ: 'Bang O',
  บางโพ: 'Bang Pho', บางซื่อ: 'Bang Sue', ลาดพร้าว: 'Lat Phrao', สุทธิสาร: 'Sutthisan', ห้วยขวาง: 'Huai Khwang',
  ศูนย์วัฒนธรรมแห่งประเทศไทย: 'Thailand Cultural Centre', 'พระราม 9': 'Phra Ram 9', เพชรบุรี: 'Phetchaburi',
  สุขุมวิท: 'Sukhumvit', ศูนย์การประชุมแห่งชาติสิริกิติ์: 'QSNCC',
  คลองเตย: 'Khlong Toei', ลุมพินี: 'Lumphini', สีลม: 'Si Lom', สามย่าน: 'Sam Yan', สะพานควาย: 'Saphan Khwai',
  อารีย์: 'Ari', สนามเป้า: 'Sanam Pao',
};

export function stationNameEn(thai: string): string {
  const base = thai.replace(/^สถานี/, '').trim();
  return EN[base] ?? base;
}

export function lineShort(line: string): string {
  if (line.startsWith('BTS')) return 'BTS';
  if (line.startsWith('MRT')) return 'MRT';
  if (line.startsWith('Airport Rail Link')) return 'ARL';
  if (line.includes('สีทอง')) return 'Gold Line';
  return line;
}
