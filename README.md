# PSY Group – Construction Purchase, Inventory & Billing ERP (Demo)

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # end-to-end business-rule tests
npm run build
```

## Demo accounts (password `psy123`)

| Username | Role |
|---|---|
| owner | Owner / Admin |
| partner | Partner |
| purchase | Purchase Manager |
| engineer | Site Engineer (Sites A, C) |
| store | Storekeeper (Site A) |
| accounts | Accountant |
| contractor | Contractor A |

`engineer2` and `store2` cover Site B. Each browser tab keeps its own login, so two roles can be shown side by side.

## Live demo script (200 wire bundles)

1. **engineer** – Material Requests → New: Site A, Wire, 200 → Submit.
2. **purchase** – open it → Approve for Quotation (4 vendors) → Quotations: Send WhatsApp / open vendor page and submit rates (₹250 for the winner). Then Send to Partner.
3. **partner** – Approve. **purchase** – Generate Purchase Order → Download PDF.
4. **store** – Material Receiving: 180 with challan (20 stays pending). Material Issue: 100 to Contractor A (stock 80 more than before).
5. **accounts** – Vendor Bills → Enter Vendor Invoice at ₹300 → Send for clarification.
6. **purchase** – clarify. **accounts** – send to Partner. **partner** – approve. **owner** – final approval.
7. **accounts** – Record payment → Vendor Ledger → Reports.

## Settings (Owner only)

- **Access Control**: set each page to Hidden, Read or Write for each role. Write is offered only where the role already does that job, plus the Vendors, Contractors, Materials and Sites master pages, so the approval chain cannot be bypassed.
- **Drop-down Lists**: units, material categories, contractor work categories, payment terms and payment modes.

## Admin (Owner) control

- Add, edit and delete records; add, revise or delete vendor quotations until a Purchase Order exists; edit a submitted request (approvals are cleared).
- A record that others depend on cannot be deleted. Delete in this order: payment → bill → material issue → goods receipt → purchase order → request.
- Activity History cannot be deleted.

## Business rules

- Totals: discount on basic value, GST on the discounted value, transport added after tax (untaxed).
- Internal bill = received and not-yet-billed quantity × approved PO rate. PO transport is payable once, on the first bill.
- Any rate, quantity, GST or charge mismatch holds the bill. It is payable at the PO amount unless the Owner records an exception.
- Owner final approval is needed for mismatched bills and bills above ₹1,00,000.
- The Partner's approval of the vendor selection is the authorisation for the PO.
- Advances need Owner authorisation.
- Stock is always calculated from opening, receipt, issue and adjustment transactions.
- Contractor account: opening balance and work bills are payable; chargeable material and payments are deducted. Free issues carry no value.

## Demo limitations (no backend)

- Data lives in this browser's LocalStorage. Back up / restore / reset under Settings.
- Vendor links work only in the same browser on this computer. Real vendors need a hosted backend.
- WhatsApp is click-to-chat: the message is prepared, you press Send. PDFs are attached manually. Automatic inbound replies need the WhatsApp Business API.
- Attachments are stored in LocalStorage (about 5 MB total): photos are compressed, PDFs are limited to 700 KB.
- Passwords are plain demo values and permissions are enforced in the browser only. This is not production security.
