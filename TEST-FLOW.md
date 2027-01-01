# PSY ERP – full workflow test

Open http://localhost:5173. Password for every demo account: `psy123` (or pick the role on the sign-in page and click Sign In).
Optional: Settings → Company & Backup → **Export backup**, then **Reset Demo Data** to start clean.

Example: 200 bundles of Wire for Site A. Note down anything confusing or slow in the last column.

## Main flow: request → payment

| # | Login | Do this | You should see | OK? | Too long / confusing? |
|---|---|---|---|---|---|
| 1 | engineer | Material Requests → New Request → Site A, Wire, 200 → Submit Request | Status "Pending Review" | | |
| 2 | purchase | Open the request → Approve for Quotation → keep 4 vendors → Approve for Quotation | 4 quotations, "Awaiting" | | |
| 3 | purchase | Quotations → pencil on each row → rates 250, 280, 270 (leave one) → Save quotation | Status "Submitted" | | |
| 4 | purchase | Rate Comparison → open the request → Send to Partner for Approval | Lowest total ₹59,000 | | |
| 5 | partner | Approvals → open → Approve | Status "Approved" | | |
| 6 | purchase | Open the comparison → Generate Purchase Order → Download PDF | New PO | | |
| 7 | store | Material Receiving → click the PO → 180, challan no., vehicle no. → Save Receiving | 20 pending | | |
| 8 | store | Material Issue → Issue Material → Contractor A, Wire, 100 | Stock is 80 more than before step 7 | | |
| 9 | accounts | Vendor Bills → Enter Vendor Invoice → that PO, rate 300 → Save invoice | "Discrepancy"; internal bill ₹53,100 against invoice ₹63,720 | | |
| 10 | accounts | On the bill, write a remark → Send for clarification | "Clarification" | | |
| 11 | purchase | Open the bill → remark → Submit clarification | "Clarified" | | |
| 12 | accounts | Remark → Resolved – send to Partner | "Partner Approval" | | |
| 13 | partner | Approve ₹53,100 (PO amount) | "Owner Approval" | | |
| 14 | owner | Approve | "Approved" | | |
| 15 | accounts | Payments → Pay on that bill → reference → Save payment | Bill shows "Paid" | | |
| 16 | accounts | Vendor Ledger, then Reports | Bill and payment both listed | | |

## Other paths

| # | Login | Do this | You should see | OK? |
|---|---|---|---|---|
| A | purchase | Return a pending request for clarification; engineer edits and resubmits | Back to "Pending Review" | |
| B | partner | Reject, or Return to Purchase Manager, on a comparison | Reason is required | |
| C | store | Receive more than is pending | Blocked (only Owner can allow it) | |
| D | store | Issue more than the stock | Blocked | |
| E | accounts | Record an advance payment; owner approves it under Approvals | "Posted" after approval | |
| F | owner | Delete a vendor that has orders | Refused, with the reason | |
| G | owner | Add, edit, then delete a new vendor | Works | |
| H | owner | Access Control: set Accountant → Vendor Bills to Read; sign in as accounts | No "Enter Vendor Invoice" button | |
| I | owner | Drop-down Lists: add a unit; open Materials → Add | New unit is in the list | |
| J | any | Top search, table filters, status cards, Excel and PDF | Results match the rows | |
