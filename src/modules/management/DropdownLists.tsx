import { useState } from 'react';
import { ArrowDown, ArrowUp, ListOrdered, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useApp } from '../../app/session';
import { saveList } from '../../services/actions/settings';
import { DEFAULT_LISTS, LIST_LABELS, listOf, type ListKey } from '../../services/lists';
import { useAction } from '../../components/common/ui';
import './settings.css';

export function DropdownLists() {
  const [key, setKey] = useState<ListKey>('units');
  return (
    <>
      <div className="vx"><div className="vx-head"><i><ListOrdered size={22} /></i><h1>Drop-down Lists</h1></div></div>
      <div className="vx lists">
        <nav aria-label="Lists">{(Object.keys(LIST_LABELS) as ListKey[]).map((k) => <button key={k} type="button" className={k === key ? 'on' : ''} onClick={() => setKey(k)}>{LIST_LABELS[k]}</button>)}</nav>
        <Editor key={key} listKey={key} />
      </div>
    </>
  );
}

function Editor({ listKey }: { listKey: ListKey }) {
  const { db, user } = useApp();
  const act = useAction();
  const saved = listOf(db, listKey);
  const [items, setItems] = useState(saved);
  const [draft, setDraft] = useState('');
  const dirty = JSON.stringify(items) !== JSON.stringify(saved);
  const add = () => { if (draft.trim()) { setItems([...items, draft.trim()]); setDraft(''); } };
  const move = (i: number, step: number) => { const n = [...items]; [n[i], n[i + step]] = [n[i + step], n[i]]; setItems(n); };
  const save = (list: string[]) => { const r = act((d) => saveList(d, user, listKey, list), 'List saved.'); if (r) setItems(r.value); };
  return (
    <section className="card">
      <header className="card-head">{LIST_LABELS[listKey]}</header>
      <div className="card-body">
        {items.map((item, i) => (
          <div className="opt-row" key={i}>
            <span>{i + 1}</span>
            <input aria-label={`Choice ${i + 1}`} value={item} onChange={(e) => setItems(items.map((x, k) => (k === i ? e.target.value : x)))} />
            <button type="button" className="btn ghost sm move" title="Move up" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={14} /></button>
            <button type="button" className="btn ghost sm move" title="Move down" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown size={14} /></button>
            <button type="button" className="btn ghost sm remove" title="Remove" aria-label="Remove" disabled={items.length === 1} onClick={() => setItems(items.filter((_, k) => k !== i))}><Trash2 size={14} /></button>
          </div>
        ))}
        <div className="opt-add">
          <input aria-label="New choice" placeholder="New choice" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button type="button" className="btn" onClick={add}><Plus size={14} />Add</button>
        </div>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={() => { setItems(DEFAULT_LISTS[listKey]); save(DEFAULT_LISTS[listKey]); }}><RotateCcw size={14} />Reset to built-in</button>
          <button type="button" className="btn" disabled={!dirty} onClick={() => setItems(saved)}>Discard</button>
          <button type="button" className="btn primary" disabled={!dirty} onClick={() => save(items)}>Save list</button>
        </div>
      </div>
    </section>
  );
}
