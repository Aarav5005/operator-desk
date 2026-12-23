# Operator Desk · Manufacturing pilot

Extract the entire package on Windows x64 and open **OperatorDesk.exe**. This is an unsigned test application. Use a separate Windows profile for each test company. Begin with fictional data. Keep the desktop app running, including when minimized. It does not launch at Windows startup.

## Walkthrough

1. The app creates a dedicated Inbox under its local user profile. Expand **Local inbox** and choose **Open inbox** to view it or **Choose folder** to create or pick a different dedicated folder. Existing files here will also be scanned. A file must stay stable for two scans. No original is moved or deleted.
2. On a fresh profile choose **Try a two-product order**. Select **Open for review** when it appears. If other files already arrived, select the desired job under Incoming work. Confirm **SKU → PO → Service request**. The source has two product rows under one reference. Each picture is a filename reference only.
3. Select **Watch one form**. Type the first product's distinct SKU, description and unit into the practice form. Choose **Finish lesson** before saving. The app matches the entered values to unique source columns. Check all suggested mappings. For multiple modules, choose Learn a sequence instead. The original browser extension can observe another single authorized form.
4. Confirm the fictional routing values and select **Approve practice entry**. The operator creates two SKU records, one multi-line PO and one request. Select the entries in the right-hand register to verify them. Reusing a matching product is allowed. Changed versions stop for review.
5. Drop a new spreadsheet with the same headings into the inbox. The app automatically prepares the mapped data. Each new layout is supervised for seven days after its first approved mapping. Only explicitly enabled local SKU and PO routines can proceed after supervision. Changed routing, extra columns, missing values, cloud documents, OCR, bills and inventory require review. Each approval is limited to the practice ERP.
6. Choose **Check values & correct a row** to edit fields individually. Corrections are recorded locally. Value edits apply once. To teach a column match instead, change the dropdowns, confirm the preview and keep Remember enabled. New assignments need approval. Never guess which three milestones apply to a repeat order.
7. Use the individual SKU, PO, Service, Bill and Inventory routines for separate sources. Inventory requires an existing SKU and a unique movement ID. IN increases stock and OUT checks stock. The simulator reports projected inventory by checking the history of a warehouse and SKU. Negative stock is refused. No real accounts or stock are changed.

## Connections

**Learning from a correction.** On a single spreadsheet order, correct the inspector, watcher, approval group or named milestones. Select the suggestion checkbox before approving. A reusable rule activates only after all practice records have been read back successfully. Matches are scoped to the same source type, headers, customer, project, factory, SKU, inspection, order type and original field value. Changes are shown in review and cannot trigger unattended entry. Never share a Windows profile or workspace between companies. A change of folder alone does not create a separate workspace.

A software publisher must configure a Google Cloud desktop OAuth client and enable Gmail and Drive APIs. For private testing select the downloaded Google **desktop** OAuth configuration JSON when prompted, or provision google-desktop.json in this directory. Do not distribute customer tokens. A production multi-customer release needs the appropriate Google review and company authorization.

- **Drive** accepts a drive.google.com/drive/folders/… link. Sign in with a dedicated account that can read the folder. The app lists direct files and downloads supported binary documents. Convert native Google Sheets to XLSX or CSV before using this pilot.
- **Gmail** requires a dedicated mailbox. The browser consent screen requests read-only account access. The pilot verifies that the selected account matches the entered address, then polls new inbox messages at about one-minute intervals. It accepts supported attachments or plain text. All email orders go to review. No reply is sent. Configure approved sender filtering in the mailbox and use a test mailbox first.
- Google refresh credentials are encrypted with Electron safeStorage. Disconnect removes the local grant from this app. Revoke access in Google to invalidate it remotely. Source files, normalized records, activity and simulated ERP data remain in the Windows user profile. They are not application-encrypted. Do not place sensitive production records here.
- **ERP** opens an authorized HTTPS test page in the system browser. Choose **Show extension**, load that folder unpacked in Chrome or Edge, then click its toolbar icon on your permitted form. The extension uses temporary tab access. It cannot automatically log in, handle MFA, navigate every portal or post without intervention. The separate practice ERP in the desktop app uses local HTML controls and a local browser register. The production portal and desktop queue are not linked for unattended execution.

## Limits and recovery

The pilot accepts files up to 12 MB. Use one values-only worksheet with headers on row 1, one row per product, dates in ISO format, and milestone names separated by |. Excel, CSV and TSV are the preferred inputs. PDF, image and text extraction is best effort using the local reader. Embedded Excel pictures, complex spreadsheets, mixed layout documents and arbitrary custom ERP controls still require adapters. A malformed file may need corrected source data and a fresh import.

A review warning or approaching service deadline can trigger a local desktop notification while the app runs. No escalation message is sent. Deadlines are checked against midnight India time. A human must check whether a service is already finished. Each interrupted job is held for reconciliation. Verify existing saves before resuming. The simulator rereads records by key to avoid repeating a save. Source files, decisions and the training log live under the app's userData/Operator directory. The local JSON queue is intended for a small single-workstation pilot.

See WEEK.md for delivery gates and STATUS.md for verification. Use node checks.cjs for the offline checks. The test switch --fixture creates an isolated temporary profile and exits after a browser run.

## Interrupted saves

After a restart or reload, select the interrupted job under Review. Check the indicated record in the practice register. Choose **Verify saved steps and finish missing entries** only when the original approved order is still correct. The operator checks each record, skips identical entries and stops on differences or a missing previously verified entry. An unconfirmed save with no matching record can be entered on resume. Resolve discrepancies in the register before retrying. Other jobs can continue.

## Transfer one reviewed step to a browser draft

1. Use an authorized HTTPS test form with fictional records. Load or reload the packaged extension in Chrome or Edge. Open the blank form and click the extension icon. Check for existing records and autosave behavior before filling.
2. Copy the exact address of the form into **Authorized ERP test page**. Select a completed practice job. Expand **Send a practice step to the browser**. Pick the SKU, PO, service, bill or movement. Review the displayed fields.
3. Select **Create one-use code**. Copy it into **Receive from Operator Desk** in the extension and receive within two minutes. Treat this code as private. A new code replaces the previous one. The temporary listener runs on the same computer. It checks the code and a hash of the exact page address. It does not authenticate the ERP company or verify the signed-in user.
4. Inspect the imported fields and match or teach the form. Confirm every mapping and check the draft before saving manually. Numbered PO lines need distinct visible labels. Forms with more than 32 source fields, custom grids and file uploads need manual handling. Repeat for each step.

Done indicates practice verification only. There is no automatic live submission, receipt or cross-system duplicate check. A new code can transfer the same entry again. Never repeat an entry without checking the ERP first.

## When a route can run automatically

Each local folder and mapping has a separate seven-day review period for each combination of customer, factory, project, order type, milestones, inspection, inspector, watcher, approval and unit. The clock starts after a remembered practice entry is verified. A new supervisor or folder needs fresh review. Older installations retain mappings but need fresh confirmation of routes. Keep Remember checked to teach an unchanged route. Suggested corrections still require review. The overall mode indicates whether automation is enabled. Check individual job reasons for exceptions.

Only eligible local SKU, PO and combined order routines can run automatically in the simulator. A mixed spreadsheet can complete known orders while leaving other POs for review. Browser transfers remain manual.

## Reminders

Open **Reminders** above the source settings. Review notices and inspection dates run independently. The app uses India time and treats a date as due through the end of that day. It alerts the day before, on the day and after the date passes. Unacknowledged overdue and review alerts repeat daily. Acknowledge silences the current stage only. Snooze delays it by one hour. Restore enables it again. These actions never approve an order or confirm that an inspection was performed. A completed data entry can still have a pending inspection.

Keep the app running. It checks the current stage on reopening. Multiple simultaneous alerts share a Windows notification, with details inside the app. Windows settings can suppress notifications. No customer, supervisor or external mailbox receives a message.

## Google intake and retries

Before connecting Gmail, optionally enter approved sender addresses separated by commas. Blank accepts all new Inbox senders. Address matching reads the From header and cannot authenticate a sender. Keep mailbox filtering enabled and review every cloud job. To change the list, disconnect and reconnect. Only new mail after connection is polled. Check the mailbox manually for messages during a disconnect.

Drive and Gmail poll independently. Failed downloads and incomplete payloads show an error in Workroom. Other files continue processing. Keep the original message in the Inbox or file in the selected folder so the next poll can retry it. Previously accepted attachments in the same message are skipped on retry. Unsupported formats and files larger than 12 MB are outside the intake scope.

## Teach several practice modules

Select a spreadsheet awaiting review. Choose **Learn a sequence** and enter distinct values from its first row in the right-hand practice form. Switch modules in the order you use them. For example, enter a product code in SKU, switch to Inventory and enter the stock movement reference. Choose **Finish lesson**. Review the displayed sequence, remaining column matches and every row. Confirm with Remember enabled. The lesson becomes reusable only after successful practice saves.

Only modules with entered values are captured. A module can appear once per lesson. Rows repeat automatically. The PO line grid is generated from mapped columns. Matching field names across modules share a source column, so use separate lessons if their values differ. SKU must precede PO or Inventory when included together. PO must precede Service when both are included. Existing records must already be present for omitted prerequisites. Inventory, billing and unfamiliar combinations always require review. This captures the five supported practice modules. The external browser extension still learns one authorized form at a time.

## Browser multi-form lessons · extension 0.5

Reload the packaged extension. On the first authorized HTTPS form open **Multi-form workflow**, give the routine a generic name and choose **Learn sequence**. Use one tab on one site. For each form supply fresh values, watch or match the fields, confirm the plan and use Fill & verify locally on a blank form. The panel records only successful read-backs. Review and save manually before navigating. After two or more verified drafts, choose **Save sequence**. Use a new routine name for changes.

For the next order, open the same site, enter the routine name and choose **Use saved sequence**. Follow the step indicator. Supply fresh values or receive a new desktop code per form and scan. Reapply the original generic entry type if loading a file changes it. The extension checks the exact URL fingerprint, tab, field layout, source names and approved mapping before each fill. Changed URLs or layouts require review. Controls with repeated or ambiguous labels may require a different ERP view.

Save and navigation remain manual. A verified draft does not prove a successful save. If a session ends or a partial fill fails, reconcile the register before starting another lesson. The panel does not resume interrupted browser sessions. Stored sequences include entry type labels and fingerprints, so keep customer data out of entry types. The extension has been tested with simulated Chrome APIs. Validate with fictional records on an authorized sandbox before company use.

## Optional Windows installation check

From a writable extracted folder, run the following in PowerShell. It runs two hidden starts with an isolated temporary profile and fictional records. The test skips cloud polling and Windows notifications. It writes test-result.json in the extracted folder. Check for exit code 0 and restart.unchanged equal to true. This does not exercise a real company account.

    $process = Start-Process -FilePath .\OperatorDesk.exe -ArgumentList '--self-test' -PassThru -Wait -WindowStyle Hidden
    $process.ExitCode
    Get-Content .\test-result.json

## Bill review

A recognizable invoice reference plus a supplier or total opens bill review when there is no existing spreadsheet lesson. Check all five fields, especially the date and currency. The reader shows conversion warnings. It does not infer a currency from a missing field. Use one row per supplier invoice with the complete invoice total. Keep invoice numbers as text to preserve leading zeroes. A matching supplier and invoice with different values is held as a revision. A different supplier can use the same invoice number. Only approve against the original. Tax breakdowns and accounting postings require separate validation.

## Review purchase documents

Text and PDF tables with recognizable SKU or description and quantity headings are expanded into separate product rows in the desktop review screen. The PO header is carried across rows. Verify the number of rows, product codes, quantities and all assignments against the original. Check the selected routine before approval. PO assumes products already exist. A combined order also needs product and inspection information. Incomplete or unclear tables can omit lines. Image OCR is English only. Browser transfers still have a 32-field limit.

## Rehearsal isolation

The built-in sample now uses its own practice register and lessons. It cannot issue a browser transfer or start the local supervision clock. Select an inbox job to return to the main register. For browser training, use a fictional document in your chosen folder and an authorized test site. Lessons and correction suggestions are scoped to the specific source and column layout. Identical inbox files still count once across channels. Use one Windows profile per company.

When upgrading, demonstrate earlier shared mappings again. Older records already saved in the main register remain there. For a clean rehearsal use a fresh test profile.

## Original SKU photos

For a single-sheet workbook with a simple anchored JPEG or PNG in an empty Picture column, inspect the thumbnail and row before approving. Map Picture to image. The practice register stores a reference to the original image. Select the completed job again to see the linked product code and choose Save original photo. Pick a new filename to avoid overwriting an existing file. The original bytes stay in the local profile. The external browser extension does not upload files. Older jobs with thumbnails only cannot export originals through this control.

## Rejected stock issues

If the practice ERP rejects an outgoing quantity and a second lookup confirms the movement is absent, open the review job. Check the source. Correct only a transcription error. If the original quantity is right, reconcile stock and retry the original movement. A quantity change cannot alter any earlier SKU or other order step. Interrupted or ambiguous saves remain locked for verification.

## Updated workroom

Drop files anywhere in the window or use Add documents. Manual imports require approval. The first available review opens automatically. Compare values in the table, expand Source and column matches for mapping changes and use Check values to correct individual rows. Open Connections for folder, Gmail, Drive and browser settings. Practice ERP opens when teaching begins. Icons are bundled from Lucide with the license in icons/LICENSE. The design review used Impeccable guidance. Neither needs an online service.
