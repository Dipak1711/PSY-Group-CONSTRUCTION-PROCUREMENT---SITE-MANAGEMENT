import { describe, expect, it } from 'vitest';
import { seed } from '../src/data/seed';
import { can, canOpen, levelOf } from '../src/app/permissions';
import { saveAccess, saveList } from '../src/services/actions/settings';
import { listOf } from '../src/services/lists';
import { pendingApprovals } from '../src/services/tasks';
import type { DB } from '../src/types';

const users = (db: DB) => Object.fromEntries(db.users.map((u) => [u.username, u]));

describe('access control', () => {
  it('keeps the standard roles until the Owner changes them', () => {
    const db = seed(), u = users(db);
    expect(can(db, u.purchase, 'po.create')).toBe(true);
    expect(can(db, u.purchase, 'selection.approve')).toBe(false);
    expect(levelOf(db, 'purchase', '/inventory')).toBe('read');
    expect(canOpen(db, u.engineer, '/payments')).toBe(false);
  });

  it('Read removes actions, Hidden removes the page and its pending items', () => {
    const db = seed(), u = users(db);
    saveAccess(db, u.owner, { accountant: { '/bills': 'read' } });
    expect(canOpen(db, u.accounts, '/bills/b1')).toBe(true);
    expect(can(db, u.accounts, 'bill.create')).toBe(false);
    saveAccess(db, u.owner, { accountant: { '/bills': 'hidden' } });
    expect(canOpen(db, u.accounts, '/bills/b1')).toBe(false);
    expect(pendingApprovals(db, u.accounts).filter((t) => t.kind === 'bill')).toEqual([]);
  });

  it('cannot bypass the approval chain or give away Owner pages', () => {
    const db = seed(), u = users(db);
    expect(() => saveAccess(db, u.owner, { purchase: { '/payments': 'write' } })).toThrow(/cannot be granted/);
    expect(() => saveAccess(db, u.owner, { purchase: { '/access': 'read' } })).toThrow(/cannot be granted/);
    expect(() => saveAccess(db, u.partner, { partner: {} })).toThrow(/permission/);
    saveAccess(db, u.owner, { engineer: { '/materials': 'write' } });
    expect(can(db, u.engineer, 'master.materials')).toBe(true);
  });

  it('drop-down lists are Owner-only and validated', () => {
    const db = seed(), u = users(db);
    saveList(db, u.owner, 'units', [...listOf(db, 'units'), ' Rolls ']);
    expect(listOf(db, 'units')).toContain('Rolls');
    expect(() => saveList(db, u.owner, 'units', ['KG', 'kg'])).toThrow(/twice/);
    expect(() => saveList(db, u.owner, 'payModes', ['UPI'])).toThrow(/Cash/);
    expect(() => saveList(db, u.purchase, 'units', ['KG'])).toThrow(/permission/);
  });
});
