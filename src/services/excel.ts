import writeXlsxFile from 'write-excel-file/browser';

export async function exportExcel(name: string, head: string[], rows: (string | number)[][]) {
  const data = [
    head.map((h) => ({ value: h, fontWeight: 'bold' as const })),
    ...rows.map((r) => r.map((v) => (typeof v === 'number' ? { value: v, type: Number } : { value: String(v), type: String }))),
  ];
  await writeXlsxFile(data as never, { columns: head.map(() => ({ width: 20 })) } as never).toFile(name.replace(/[^\w-]+/g, '-') + '.xlsx');
}
