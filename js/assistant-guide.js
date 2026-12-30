/* The app guide the assistant answers how-to questions from. Keep it in step with the app:
   when a feature changes, change its section here. One section = one topic; keys = extra words people use. */
const AA_GUIDE = [
{id:'jobs', t:'Jobs page (home screen)', k:'home main list cards tiles filter search sort find job kpi dashboard chips waiting answer follow up due date days customer',
 x:`The Jobs page (📋 Jobs) lists every bid and job as cards. Each card shows the SV # or job #, name, status color and bid total. Above the list:
- Filter chips: Active (Estimating + Bid Sent + Awarded, not completed), All, Estimating, Bid Sent, Awarded, Completed, Lost, No Bid, and 🗑 Recently deleted.
- Two boxes at the top: **Estimating** (how many bids are being worked up, and how many are due within 7 days) and **Waiting on an answer** (sent bids, and how many have waited over 30 days). Tap a box to see those bids, most urgent first.
- Search box: type any words from the job name, SV #, job #, customer, location, description, notes or a file name. Searching also finds change orders.
- Sort: Newest first, Bid value, Job name, Priority, Waiting longest, Bid due soonest.
A sent bid's card shows how many days it has waited for an answer (red after 30 days, or when it has no sent date). A bid being estimated shows its due date when **Bid due** is filled in on Bid information.
Click a card to open the job window. Close it with Close.`},
{id:'followup', t:'Bid follow-up, customer, lost reason and job links', k:'follow up waiting answer days due date bid due customer lost reason why lost link share text send copy link foreman',
 x:`- **Bid due** and **Customer** are boxes on a job's Bid information card and on New bid. Both are optional.
- Customer: type it or pick one used before. If left empty it fills from the first address line when a quote letter is made. A new quote letter starts from the address on the last letter made for that customer, and a new billing request starts with the customer as Bill to.
- When a bid is marked **Lost** the app asks why once (Price, Went to another contractor, ...). You can skip it. The reason shows on the card and in Bid information.
- **Link to a job**: open the job, press **Actions**, then **Send a link to this job** (on a phone it opens the share sheet, so it can go in a text) or **Copy job link**. Whoever opens the link signs in first, then lands on that job. The link holds no job name or price.`},
{id:'newbid', t:'Start a new bid', k:'create add new bid job estimate begin sv number request',
 x:`Press **+ New bid** (top of the menu). A guided window walks through 4 steps:
1. Details: job name, location and description.
2. Recap: drop the recap spreadsheet (.xlsx) to fill the bid builder, or press Skip for now.
3. Review: check the imported lines, then import them into the bid builder.
4. Quote letter: make the Word + PDF letter.
No SV # yet? Use **✉ Email for SV #** in the New bid window to email a request; add the SV # to the job when it comes back (Bid information > SV number).
After it is created, a "Bid steps" strip on the job shows which step is next with a Continue button.`},
{id:'jobwin', t:'Inside a job (job window layout)', k:'open job window drawer cards sections layout header tabs fold collapse expand hide minimize drop down',
 x:`Opening a job shows, top to bottom:
- Header: the SV # / job # button (menu with copy and job number options), a Bond pill on jobs with the bond turned on, the status drop-down, **Actions** and Close.
- Change order tabs (Main job, CO 1, CO 2...) with the Revised total, when the job has change orders.
- Cards: Bid information, Job chat, Files, Build the bid (bid builder), and Job financials on awarded jobs (awarded jobs open on Job financials first).
- Tracking tabs: Material (sub tabs Orders, On job, Quotes), Labor, Hotel & Per Diem, 🧰 Tools.
Every card can fold: tap its title (or the small arrow) to fold it to one line with a short summary, tap again to open it. **Expand all** / **Collapse all** sit above the first card. Which cards are open is remembered for your sign-in on this device. Key cards (Bid steps, Files, Job financials, Job tracking, and Build the bid on bids) start open; Bid information and Job chat start folded.
Bid information holds SV number, job number, job name, location, description, customer, P&P bond, priority, estimate status, start date, bid due, sent date, % complete, bid total and notes. Changes save by themselves and show live to the team.`},
{id:'status', t:'Job status (Estimating, Bid Sent, Awarded, Lost, No Bid)', k:'status award awarded won lost sent no bid change status mark',
 x:`Every job has one status, set with the drop-down in the job header:
- Estimating: working up the number.
- Bid Sent: submitted, waiting to hear back.
- Awarded: approved; job tracking (material, labor, hotel & per diem, tools, job financials, Project Manager logs) unlocks.
- Lost: went to someone else.
- No Bid: declined or deferred.
- Completed: an awarded job whose work is finished. Picking it is the same as Actions > Mark job completed (it asks first, and removes the job's quote PDFs saved online). The job leaves Active and shows under the Completed chip. Pick Awarded to reopen it. Only awarded main jobs can be completed.
Actions > Mark as Awarded does the same as picking Awarded. On a change order, Awarded counts as Approved and Lost / No Bid as Rejected.`},
{id:'buyout', t:'Buyout & field card (material list, RFQ, quote compare, change request, open items, submittals, spec lookup)', k:'material list rfq request for quote revision rev quote compare compare quotes supplier best price missing short over odd price change request revision request open items field check punch verify submittal submittals approved stamp spec specification lookup paragraph',
 x:`Every job has a **Buyout & field** card (folded by default; tap its title). Five tabs:
- **Material list**: your list with sections and Item / Description / Unit / Qty. Press **Paste / read a list** to paste rows, read an RFQ or material list PDF from Files or this device, or start from a quote's lines. Edit any cell in place. When a list worked up outside the app is added to Files as an Excel file (columns Section, Qty, Unit, Size, Description, named like "... Material List ... rows.xlsx"), the tab and the file's row in Files show **Load into Material list**. It asks first, then replaces the list; the list it replaced is kept under **Earlier lists** with **Put back**. Estimators and managers only. **Make RFQ PDF** saves a numbered revision (original, Rev 1, Rev 2...) and makes the supplier-neutral RFQ PDF (Item, Description, Unit, Qty only; no supplier names, part numbers or notes) with a "What changed" list at the end. The PDF downloads, goes to Files and to the job folder's 04 Material Quotes & POs. Earlier revisions are under RFQ revisions.
- **Quotes**: read supplier quote PDFs (from Files or this device) or pasted quote text. Lines are matched to your list by size, product words and model numbers. Each line shows qty @ unit price and flags: Missing, Short, Over, odd price (priced per 100, 3x the other quote, unit mismatch), Quoted <other model> (different product). The lowest clean price is marked Best, and "Best price per line" adds them up. **Problems only** hides lines with no flags. Open a quote's **lines** to fix a qty/price or pick the right list item. **Change request** makes the MATERIAL QUOTE - REVISION REQUEST sheet for that supplier (Add / Increase / Reduce or delete / Change product), with check boxes to leave rows out.
- **Open items**: open items and field checks. Type one and press Add; check it off when done (works on a phone). Add what you found in the line under it.
- **Submittals**: number, what it is, what it Covers (product words like GRUVLOK, NIBCO LD-2000), status (Not submitted, Submitted, Approved, Approved as noted, Revise & resubmit, Rejected), dates, stamp/comments and a file from Files. Material list items with no approved submittal covering them are flagged.
- **Spec**: paste spec sections (saved on the job) or tick spec PDFs in Files, type an item (e.g. air vent) and press Find. The matching paragraphs show with their section, with **Copy exact text**. On a desktop computer, **Ask the Assistant** hands the paragraph to the Assistant.
View-only accounts can read everything but not change it.`},
{id:'actions', t:'Actions menu (job header)', k:'actions menu button options more delete job',
 x:`The **Actions** button in the job header holds: job number options (Change to job number..., Edit, Remove, copy), New change order, Quote letter, Import a recap (.xlsx), RFI, Warehouse forms, Print all files, Project manager logs, Mark as Awarded, Mark job completed / Reopen job, Add as change order to another job / Make this its own job again, and Delete this job (it goes to Recently deleted for 30 days).
View-only accounts only see the copy items.`},
{id:'jobno', t:'Job number vs SV number', k:'job number sv number id rename change number',
 x:`New bids are known by their SV # (for example SV26-1545). When a job is awarded and the company gives it a job number, open the job, press the SV # button or Actions, choose **Change to job number...**, type it and press Save job number. The job number becomes the main ID; the SV # stays on the job and still works in search, PDF intake and links. Edit or remove it from the same menu ("Go back to SV number").`},
{id:'bidbuilder', t:'Bid builder (Build the bid)', k:'bid builder build estimate price markup o&p labor hours material quotes subs rentals expenses suggested total rates locals escalation consumables tax',
 x:`The **Build the bid** card prices a bid. Tabs: Supplier Quotes, Subcontractors, Equipment Rentals, Labor Estimate, Job Expenses. Add lines with + Add line (or paste rows from Excel).
- Supplier Quotes: supplier, quote #, scope, recap line, amount, Use in bid. On a quote already in the list, the quote # and the amount can be typed over right in the line (saved when you leave the box or press Enter). Settings on this tab: consumables ($/MH or lump), sales tax %, material O&P %.
- Subcontractors: company, trade, outside sub or Action dept, quote, status; O&P on subs & rentals %.
- Labor Estimate: classification, straight time or overtime, hours. Rates picks the labor rate set (Edit rates for another state or local); escalation hours, clean-up %, O&P on labor & expenses %.
- Job Expenses: hotel, per diem, travel time and others; tool & truck $/day, inter office $.
The totals box shows Material, Labor & expenses, Subcontracts, Bond, and **Total price with bond**. Press **Use as bid total** to copy it into the bid total.`},
{id:'revisions', t:'Revisions and revision history', k:'revision rev save revision history restore older version compare',
 x:`In the bid builder press **💾 Save as Rev N** to keep a snapshot of the bid. **Revision history** lists every revision with its total; you can view one and use **Restore into working copy** to go back to it. Importing a recap can save a revision too, and the history shows what changed between revisions.`},
{id:'recap', t:'Import a recap / Fill recap sheet', k:'recap xlsx excel spreadsheet import fill recap sheet install recap material list template',
 x:`**📥 Import a recap (.xlsx)** (in the bid builder or Actions) reads a company RECAP workbook: labor, material, subs, rentals, expenses and markups. A review window lists every line and, for a later revision, what changed; press **Import into bid builder**. A copy of the recap is saved to the job's Files.
**📄 Fill recap sheet** does the opposite: it writes the bid builder into the blank company RECAP form (uploaded once under Rates & settings > Recap form), checks that the recap total matches the app, and saves the filled workbook to Files.`},
{id:'federal', t:'Payment & performance bond', k:'bond payment performance p&p 150000 tiered',
 x:`The app never asks about the bond. When a job needs one, set "P&P bond" to Add bond in Bid information. It adds a payment & performance bond to the price over $150,000: 2.5% on the first $100,000, 1.5% from $100,000 to $500,000, and 1.0% above $500,000, figured from that bid's own total. Jobs of $150,000 or less, and jobs with the bond off, get no bond. The bond also counts as a cost in Job financials.`},
{id:'letter', t:'Quote letter', k:'quote letter proposal word pdf docx clarifications scope letter table make letter',
 x:`Press **✉️ Quote letter** (bid builder) or Actions > Quote letter. Fill the form: addressee, project, scope of work lines, price, and clarifications. Clarifications come from a drop-down with check boxes; **Manage list** edits the shared list for everyone. A letter can include a table. Press **Preview** to see the pages, then **Make Word + PDF**: both files download and are saved to the job's Files. The company's blank letter is uploaded once under Rates & settings > Quote letter form. Saved letters open as pages with Download PDF and Download Word.`},
{id:'files', t:'Files card (job files)', k:'files documents pdf upload attach open download rename print zip letters recaps quotes forms where saved',
 x:`Each job has one **Files** card listing quote PDFs, quote letters, recaps, RFIs, warehouse forms and other uploads. Chips filter it: All, Quotes, Recaps, Letters, RFIs, Forms. Buttons: **⬆ Quote PDF** (material quote, also shows under Material > Quotes) and **⬆ Letter or document**. **View** opens any PDF or quote letter as pages inside the app. You can also download it, or rename it with the pencil (a letter's Word and PDF copies rename together). **Print all** builds one PDF with a cover list of every file, or a .zip of the originals. Files live online in the shared workspace. View-only accounts can open, download and print but not upload, rename or delete.`},
{id:'material', t:'Material tab (orders, on job, quotes)', k:'material orders po supplier delivered shipped on job items quotes received cost',
 x:`On awarded jobs the **Material** tab has three sub tabs:
- Orders: quote / PO #, date ordered, description, supplier, cost, notes. The total is the job's material cost.
- On job: part #, description, qty, received, unit, unit price, supplier, doc #, status (Needed, Quoted, Ordered, Shipped, Partial, Delivered, Returned).
- Quotes: material quote PDFs, with supplier, document # and total read from the PDF.
Tick the check boxes (or select all) to delete several lines at once; an Undo toast lets you take it back, and deleted lines also go to Recently deleted.`},
{id:'labor', t:'Labor and Hotel & Per Diem tabs', k:'labor hours employee overtime time sheet hotel per diem travel nights days',
 x:`**Labor**: date, classification, employee, straight time, overtime or double time, hours. Wage, H&W and labor cost are worked out from the job's labor rates.
**Crew** (top of the Labor tab, awarded jobs): press **+ Assign people** and check the crew from Contacts, each with a rate class. Their hours are typed on the job's **Time sheet**, one box per person per day, and land in the Labor Hours list. Hours do not fill in by themselves any more (auto hours and the work schedule were removed in v1.15; hours already saved stay).
**Hotel & Per Diem**: date, employee, hotel nights, per diem days. Cost uses the hotel rate and per diem in Rates & settings.
Both totals feed Job financials.`},
{id:'timesheet', t:'Time sheet', k:'time sheet timesheet weekly hours crew sign signature customer approval email send service week ending overtime fill',
 x:`Open an awarded job > **Labor** tab > **Time sheet**. One sheet per job per week (Monday to Sunday).
1) **+ Add people** if the crew is not on the job yet, and pick each person's rate class. 2) Type each person's straight time hours in the box for the day. For overtime or double time, press **+ Overtime** or **+ Double time** under the person and type those hours in the row that opens. What you type goes straight into the job's Labor hours, the way you typed it: the app does not move hours past 8 or weekend hours to overtime. Double time is costed at twice the straight wage. **Fill 8s Mon to Fri** fills the empty weekday boxes up to today. 3) Add the phase, PM, foreman, the work done each day and any equipment. 4) If the job needs it, tap the signature box and have the customer type their name and sign with a finger. 5) **Send time sheet** makes the PDF on the company's own Timesheet form, saves it to the job's Files, and opens your own mail app with the PDF: on a phone pick your mail app and paste the addresses (they are copied for you); on a PC the PDF downloads and a new email opens, then drag the PDF in. Press **Mark as sent** after it goes out.
A made sheet is locked. To change its hours press **Make a new sheet**; the earlier PDF stays in Files.
The blank Timesheet form and the addresses the sheets go to are set once under **Rates & settings > Time sheet form**.`},
{id:'financials', t:'Job financials', k:'financials profit remaining cost budget revised total spent margin money',
 x:`Awarded jobs show **Job financials**: bid total + change orders = revised total, minus material, labor, hotel & per diem and (if turned on) bond = remaining. Costs logged on linked change orders count against the main job too.`},
{id:'co', t:'Change orders', k:'change order co cor add change order new change order price extra work linked',
 x:`A change order is priced as its own linked bid. Press **+ New change order** (top menu) or open an awarded job and choose Actions > New change order. It gets its own bid builder, recap and quote letter, and shows as a CO tab (CO 1, CO 2...) on the main job with the Revised total. Mark it Awarded when approved. To link an existing bid to a job as a change order use Actions > Add as change order to another job; Make this its own job again undoes that. Old change orders typed in before v0.38 are under the Earlier COs tab.`},
{id:'tools', t:'Tools tab and warehouse forms', k:'tools tool request gang box cmod warehouse truck trip shop stock forms equipment',
 x:`The **🧰 Tools** tab on awarded jobs holds tool requests and the Cmod gang box link. Add tools to a list, then mark them pulled. **Warehouse forms** (Actions or the tool list) fills the company Truck Trip Request, Tool & Equipment Requisition and Shop Stock forms from a tool list. From **Actions** it opens straight away: one list back opens that list, several lists ask which one, and with none it points to the crew link. The window asks 7 things (T&M, customer timesheet, deliver date and time, pickup date and time, hazards). Everything else is filled from the job, the tool list and last time, under **Already filled in > Change**; the crew name and job address are typed once. **Move something** switches a line between the Tool Request and the Shop Stock Ticket, and **Check** lists every box that will print. The filled forms are saved to Files, and ✉ Email the warehouse starts the email.`},
{id:'followups', t:'Follow-ups list (Estimating page)', k:'follow up follow-ups followups to do todo list owe owed waiting dates reminder estimator estimating check off add a line',
 x:`**🧮 Estimating > Follow-ups** is a to-do list that only the owner and Plumbing estimators can open. The number on the Estimating button is how many lines are still open. It has four lists: **First up**, **You owe**, **Owed to you** and **Dates**, with the next date on top. Tap a line to check it off; tap again to put it back. **Add a line**: type it, pick You owe, Owed to you or A date, add the job and a due date if you want, then Add. Lines you typed are marked **You added** and have an **Edit** button to change or remove them. **Hide checked lines** at the bottom tucks finished lines away.`},
{id:'rfi', t:'RFI maker', k:'rfi request for information clarification question engineer',
 x:`Actions > RFI (or **＋ New RFI** in Files) fills the company Request for Information / Clarification form for the job with the next RFI number. Write the question (it can run to 2 pages) and the answer when it comes back. It makes Word + PDF and saves both to Files; the RFIs chip and the RFI log list them. The blank RFI form is uploaded once in Rates & settings > RFI form.`},
{id:'foremanlogin', t:'Foreman login (what a foreman sees and can do)', k:'foreman login role title field crew awarded no prices hide prices field copy send report hours field check share file show to foremen sent in people',
 x:`A person with the **Foreman** title (Rates & settings > People) signs in to the same app and gets the field side only.
- **Sees**: only the jobs assigned to them. In Rates & settings > People, press **Jobs** next to a foreman and tick their jobs (awarded jobs that are not completed are listed; change orders come with their job). Adding a new foreman asks for their jobs first. A new foreman with no jobs ticked sees nothing. On a job: number, name, customer, address, description, field checks, the material list (no prices), crew and hours, files, and the job chat.
- **Never sees**: bids, bid totals, labor rates, markups, quote letters, recaps, material quotes, billing, the Project Manager page, Estimating or Rates & settings. This is blocked in the Firebase rules, not just hidden: a foreman's phone only ever downloads a field copy of each job that has no prices in it.
- **Can do**: fill in and send the **weekly report**, answer and check off **field checks**, fill out, get signed and send the job's **time sheet** (hours for the last 14 days), open the **site walkthrough**, **request tools**, and post in the job chat.
- **Material**: on the **On site** list (what the office sent to the job) a foreman ticks each line when it arrives. The office sees "On the job", the date and who, under that line. The Order and Return lists can't be ticked or changed by a foreman, so RFQs are not affected. Under the lists, **Material we had to get** is where a foreman adds what the crew picked up or bought for the job (what, qty, unit, where from). The office sees those lines in the job's Material list under **Picked up by the crew** and can clear them.
- What a foreman sends is filed into the job the next time a manager, an estimator or the owner has the app open. A sent report shows as **Sent in** in the Foreman's report list until the office makes its PDF.
- **Files**: foremen get the weekly report PDFs and the walkthrough prints. Any other file is shown to them only after the office turns on **Foremen** next to it in the job's Files card. Quote letters and recaps can't be turned on.
- A job link (Actions > Send link) opens that job for a foreman after sign-in, if the job is awarded.
- The Foreman title can only be given once the Firebase rules of v1.15 (revision 2026-12-23) are published. The rules check in Rates & settings shows it.`},
{id:'walkthrough', t:'Site walkthrough (Before we draw, photos, Google Drive folder, crew link)', k:'site walk walkthrough checklist before we draw survey existing conditions photo photos camera picture google drive folder action jobs crew link dont know follow up no signal offline new job',
 x:`**Site walkthrough** (in the menu; **Walk** on a phone) is the list to fill in at the job site, before anything is drawn or priced.
- Pick a job, or **New job** to make one on the spot. It is added to the job list as a bid.
- **Before we draw** is on top: about 10 tap questions (water source, pipe material and size, fittings, the main drain, what else is on the line, ceiling, framing). Tap more than one where it says so. **Don't know** is fine: it marks the question to follow up.
- **More questions** underneath holds the full list (46 questions in 7 sections). Open it only if the job needs it. Answers saved before v1.18 are still there.
- **Photos**: when the owner has set up Google Drive (Rates & settings), each question has a camera button. The photo is made smaller on the phone and saved in the job's folder in the "Action Jobs" Google Drive, in "Walkthrough photos". The app keeps only a small preview and the link. Tap a preview to open the photo in Drive. With no signal a photo waits on the phone and goes up by itself later.
- **Google Drive folder**: with Drive set up, a new job (New bid, or New job in the walkthrough) gets its folder in "Action Jobs" in the same step. A folder that is already there for that SV # is used. If Google can't be reached the job is still made and the folder follows. The folder link is on the walkthrough's **Prints & photos** tab.
- **Crew link**: sends someone a link to the same list with no sign-in. After it has opened once with a signal it opens again without one, and answers and photos send when the phone is back in range. Their answers come back under **Crew link**; **Use these answers** adds them to the job.
- Owner only: **Rates & settings > Google Drive for job folders and photos** holds the web address of the Google script. Empty means off: no camera buttons and no folders.`},
{id:'foremanhelp', t:'How to help for foremen (How to page, ? on cards, walk-through, home screen)', k:'how to help guide steps instructions training show walk through tour question mark home screen install add to home screen save app iphone android invite email foreman',
 x:`A Foreman login gets help built into the app. The office does not see it.
- **How to** (a button in the menu): one page of short numbered steps for each thing a foreman does: save the app to the home screen, sign in or reset a password, find a job, send the weekly report, fill out the time sheet, answer a field check, check material and mark it on site, open prints and files, the site walkthrough, request tools, ask the office a question, and working with no signal.
- **?** on each card of an open job: tap it and the steps for that card slide up.
- **Walk-through**: the first time a foreman signs in on a phone or computer, the app points at the job list, the Field card, the Time sheet card, the ? and the How to button. **Show me around again** at the bottom of the How to page plays it again.
- **Home screen**: on a phone or tablet a reminder shows above the job list until the app is opened from the home screen. **Not now** hides it for a week. iPhone: open the app in Safari, tap Share (it may be behind the three dots), then Add to Home Screen, then Add. Android: open it in Chrome, tap the three dots, then Add to Home screen or Install app, then Install.
- The **invite email** (Rates & settings > People) carries the same home screen steps for iPhone and Android, for every title.`},
{id:'foreman', t:"Foreman's weekly report", k:'foreman report weekly field report complete next hold ups delays downtime outage shutdown questions custom customize add question',
 x:`Actions > **Foreman's report** keeps a weekly report per job: Foreman, Week ending, Date and four sections (What was complete this week, Where are we going next, Any hold-ups/ Delays encountered, Scheduled downtimes/ outages; outages must be submitted a min. of 10 working days in advance). **Make PDF** makes a one-page fillable PDF and saves it to Files (Foreman reports chip). **Blank PDF to send** downloads the form with the job name and number filled in for the foreman to fill out. **Upload a filled report** saves the foreman's PDF to Files and reads what they typed into the log. **Questions** (in the report window) sets this job's own questions: add from the drop-down of common questions or type your own, move them up or down, remove them (up to 8, all on one page). Reports already made keep the questions they were made with.`},
{id:'chat', t:'Job chat', k:'chat message team talk comment note badge',
 x:`Every job has a **Job chat** card for team messages about that job. A badge on the job card shows new messages since you last opened it. Messages are shared live with everyone who can sign in. View-only accounts can read the chat.`},
{id:'pm', t:'Project Manager page (change order / submittal / RFI logs, inspections, foreman reports, meetings)', k:'project manager pm change order log pco possible change submittal log rfi log inspection inspections inspector failed re-inspection foreman weekly report meeting meetings action items minutes oac',
 x:`**📐 Project Manager** lists awarded jobs with what is still open on each. Billing (schedule of values, pay apps, retainage, billing plan) was taken off this page in v0.96. For a job, the tabs are (a number on a tab is what is still open; red means something is late):
- **Change orders**: the change order log. Lists the change orders made with + New change order (amount, Pricing / Sent with days waiting / Approved / Rejected, the GC's CO number or a note) and, under it, **Possible changes** not priced yet (what changed, where it came from, first noticed, rough amount). **Price it** starts a change order from one.
- **Submittals**: the same submittals as the job's Buyout & field card, as a log: status, sent to GC, returned, days out, plus spec section, needed on site and long lead.
- **RFIs**: every RFI made in the RFI maker for the job and its change orders: sent to, date, Draft / Open with days open / Answered, cost and schedule impact. Open goes to the RFI; Change order starts one from it.
- **Inspections**: each inspection (underground, rough-in, top-out, tests, final): asked for, inspection date, inspector, result, re-inspection, notes.
- **Foreman reports**: the weekly foreman's reports for the job, newest first, with hold-ups and outages and the latest report's answers. Warns when no report has come in for more than 10 days.
- **Meetings**: notes from each GC or owner meeting with action items (what, who owes it, due, done). Open action items from every meeting show at the top.
Project manager accounts can edit this page, including submittals, RFIs (made in the RFI maker and saved to Files) and starting a change order (an estimator or manager prices it). Foreman reports need an account that can edit jobs. View-only accounts can look.`},
{id:'intake', t:'PDF intake (supplier PDFs from email)', k:'pdf intake email outlook supplier quotes order acknowledgement folder documents action projects auto file',
 x:`**📥 PDF intake** works on a Windows PC in Chrome or Edge (not phones). Press Connect Action Projects folder once and pick the folder in Documents. A small Outlook script (Get Email PDFs) saves supplier PDFs from email into the intake folder; the app reads each PDF, matches it to a job by SV # or job #, files it into the job's folder and adds material lines. Use ↻ Check folder now to look again and ⇪ Add PDFs from job folder for files already in a job folder. Filed items show under Recently filed.`},
{id:'settings', t:'Rates & settings', k:'settings rates labor rates overtime insurance hotel per diem contacts templates people appearance export import backup',
 x:`**Rates & settings** holds: Contacts (used by the SV request, tools and warehouse forms), Rates (OT multiplier, insurance & taxes %, hotel rate per night, per diem per day), the payment & performance bond formula, standard labor rates by classification, saved locals (rate sets for other states), and the blank company forms (Recap form, Quote letter form, RFI form). The owner also manages People who can sign in there. Export backup saves everything to a file; Import backup loads one.`},
{id:'access', t:'Sign-in titles and view-only access', k:'access permission role title view only boss edit cannot change manager estimator department invite people password sign in',
 x:`Each person who signs in has a title:
- Plumbing manager and Plumbing estimator: can edit everything.
- Plumbing project manager: edits the Project Manager page (change order / submittal / RFI logs, inspections, meetings), makes RFIs and starts change orders; views the rest of each job.
- Plumbing department (View only): sees everything, changes nothing.
- Read only login: opens jobs and files and can add new files, nothing else.
The owner adds people under Rates & settings > People who can sign in, which makes an invite with a temporary password. Forgot your password? Use the link on the sign-in page.`},
{id:'trash', t:'Recently deleted and undo', k:'delete deleted restore undo trash recover removed',
 x:`Deleted jobs and lines go to **🗑 Recently deleted** (a chip on the Jobs page) for 30 days. Press Restore to bring one back, or Delete forever. **Delete all** at the top empties the whole list at once, for good, along with any files saved online for those jobs. Deleting lines also shows an Undo toast for a few seconds.`},
{id:'complete', t:'Mark a job completed', k:'complete completed finish close out reopen done',
 x:`When an awarded job is done, Actions > **Mark job completed**. It removes the material quote PDFs stored online (files on the PC stay) and marks the job completed. Reopen job brings it back.`},
{id:'devices', t:'Phones, tablets, appearance', k:'phone iphone ipad tablet mobile dark mode light appearance home screen device',
 x:`The app works on phones, tablets and computers, and updates live. On phones a tab bar at the bottom has Jobs, PM, New bid, New CO and Intake. Light, Dark or System appearance is set with the buttons in the menu. To put the app on a phone's home screen: on iPhone open it in Safari, tap Share, then Add to Home Screen; on Android open it in Chrome, tap the three dots, then Add to Home screen or Install app. PDF intake needs a PC. Action Assistant is only on desktop computers.`},
{id:'assistant', t:'About Action Assistant', k:'assistant ai help private model download offline how does this work gpu',
 x:`Action Assistant runs a small language model inside this browser on this computer. It downloads once (about 1 GB, or about 2.3 GB for the larger model) and is then kept in the browser; questions, job data and files never leave the computer. It answers from this guide, the job you pick and the text of that job's PDFs, Word letters and recaps (scanned PDFs are read with on-device text recognition). It can't click or change anything. It is smaller than cloud assistants, so check numbers against the file. It needs a desktop browser with WebGPU (current Chrome or Edge).`}
];

/* Action Assistant: a private helper that runs on this computer.
   - The model (Qwen3, through WebLLM on WebGPU) runs inside the browser. Its weights download once from
     huggingface.co and stay in the browser's storage. Questions, job data and file text are never sent anywhere.
   - Answers come from AA_GUIDE (how the app works), the job picked in the panel, and the text of that job's
     PDFs, Word letters and recaps (pdf.js; scanned pages through tesseract.js, also on this computer).
   - Desktop only: it is not shown, and its code is never loaded, on phones and tablets.
   - It can't change anything, so view-only accounts use it the same way. */
const AA = window.AA = {
  MODELS: [
    {key:'std', name:'Standard', base:'Qwen3-1.7B', size:'about 1 GB', vram:2100, note:'Quick. Fine for most questions.'},
    {key:'big', name:'Better answers', base:'Qwen3-4B', size:'about 2.3 GB', vram:3500, note:'Slower, needs a stronger graphics chip.'}
  ],
  CTX: 4096,          // tokens the model sees at once (prompt + answer)
  CTX_CHARS: 7600,    // budget for guide + job + file text in one question (~2,100 tokens)
  el: null, engine: null, lib: null, state: 'idle', f16: false, gpuOk: null, modelKey: null,
  msgs: [], busy: false, jobId: '', fileSel: 'all', local: [], texts: new Map(), ocr: null,

  /* ---------- desktop gate ---------- */
  desktop(){
    const ua = navigator.userAgent || '';
    if(/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle|PlayBook|BlackBerry/i.test(ua)) return false;
    if(navigator.platform==='MacIntel' && navigator.maxTouchPoints > 1) return false;          // iPad that says it's a Mac
    if(!matchMedia('(pointer:fine) and (hover:hover)').matches) return false;                    // touch-first devices
    return Math.max(screen.width, screen.height) >= 1180 && Math.min(screen.width, screen.height) >= 700;
  },
  init(){
    if(document.getElementById('btnAssist')) return;
    if(!this.desktop()){
      // a page opened in the background can report no screen or pointer yet: look again once it is in use
      if(!/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) && !this._retry){
        this._retry = () => { if(this.desktop()){ ['resize','focus','pointermove','visibilitychange'].forEach(e=>removeEventListener(e, this._retry)); this.init(); } };
        ['resize','focus','pointermove','visibilitychange'].forEach(e=>addEventListener(e, this._retry, {passive:true}));
      }
      return;
    }
    document.documentElement.classList.add('aa-desk');
    const b = document.createElement('button');
    b.className = 'btn'; b.id = 'btnAssist'; b.type = 'button';
    b.title = 'Ask how the app works, or ask about a job\'s files. Runs on this computer.';
    b.innerHTML = this.ICON.mark + '<span>Assistant</span>';
    const pm = document.getElementById('btnPM'); pm ? pm.after(b) : document.querySelector('header').appendChild(b);
    b.onclick = () => this.toggle();
    // a job window covers the menu, so each open job gets its own Ask button beside Close
    const dr = document.getElementById('drawer');
    if(dr) new MutationObserver(()=>{
      const c = dr.querySelector('#dClose'); if(!c || dr.querySelector('#aaJobBtn')) return;
      const a = document.createElement('button'); a.className = 'btn aajobbtn'; a.id = 'aaJobBtn'; a.type = 'button';
      a.title = 'Ask Action Assistant about this job and its files'; a.innerHTML = this.ICON.mark + '<span>Ask</span>';
      a.onclick = () => { this.lastOpen = undefined; this.open(); };
      c.before(a);
    }).observe(dr, {childList: true});
    document.addEventListener('keydown', e=>{ if(e.key==='Escape' && this.el && this.el.classList.contains('open') && !document.querySelector('.modal.open')) this.close(); });
  },

  ICON: {
    mark: '<svg class="aaic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4.5h12a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3H4A1.5 1.5 0 0 1 2.5 13V6A1.5 1.5 0 0 1 4 4.5z"/><path d="M6.5 9.5h.01M10 9.5h.01M13.5 9.5h.01" stroke-width="2.2"/></svg>',
    x: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>',
    send: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5"/></svg>',
    stop: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor"/></svg>',
    lock: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>',
    clip: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 7.5 8.2 12.3a3 3 0 0 1-4.3-4.2l5-5a2 2 0 0 1 2.9 2.8L6.9 10.8a1 1 0 0 1-1.4-1.4L10 4.9"/></svg>',
    more: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="1.3" fill="currentColor"/><circle cx="8" cy="8" r="1.3" fill="currentColor"/><circle cx="12.5" cy="8" r="1.3" fill="currentColor"/></svg>'
  },
  u: p => new URL(p, location.href).href,
  h: s => String(s ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),

  /* ---------- panel ---------- */
  build(){
    if(this.el) return;
    const el = this.el = document.createElement('section');
    el.className = 'aa'; el.id = 'aaPanel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Action Assistant');
    el.innerHTML = `
      <div class="aahd">
        <div class="aattl"><span class="aalogo">${this.ICON.mark}</span><div><b>Action Assistant</b><span class="aasub">${this.ICON.lock}Runs on this computer · private</span></div></div>
        <div class="aahdb"><button class="aaib" id="aaMore" type="button" title="Model and storage" aria-haspopup="menu">${this.ICON.more}</button><button class="aaib" id="aaX" type="button" title="Close (Esc)">${this.ICON.x}</button></div>
      </div>
      <div class="aactx" id="aaCtx"></div>
      <div class="aabody" id="aaBody" aria-live="polite"></div>
      <form class="aacomp" id="aaForm" autocomplete="off">
        <div class="aain"><textarea id="aaQ" rows="1" placeholder="Ask how to do something, or about this job's files" aria-label="Your question"></textarea>
          <button class="aasend" id="aaSend" type="submit" title="Send (Enter)">${this.ICON.send}</button></div>
        <div class="aafoot">Small on-device model. Check numbers against the file.</div>
      </form>`;
    document.body.appendChild(el);
    el.querySelector('#aaX').onclick = () => this.close();
    el.querySelector('#aaMore').onclick = e => this.menu(e.currentTarget);
    const q = el.querySelector('#aaQ');
    q.addEventListener('input', () => { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 140) + 'px'; });
    q.addEventListener('keydown', e => { if(e.key==='Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); this.submit(); } });
    el.querySelector('#aaForm').onsubmit = e => { e.preventDefault(); this.busy ? this.stop() : this.submit(); };
    el.addEventListener('dragover', e => { if([...e.dataTransfer.types].includes('Files')){ e.preventDefault(); el.classList.add('drop'); } });
    el.addEventListener('dragleave', e => { if(e.target===el) el.classList.remove('drop'); });
    el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('drop'); this.addLocal([...e.dataTransfer.files]); });
  },
  toggle(){ this.el && this.el.classList.contains('open') ? this.close() : this.open(); },
  async open(){
    this.build();
    // follow the job that is open, unless the person picked another one here
    this.follow(true);
    this.el.classList.add('open'); document.getElementById('btnAssist').classList.add('on');
    clearInterval(this._tick); this._tick = setInterval(()=>this.follow(), 800);
    await this.view();
    setTimeout(()=>this.el.querySelector('#aaQ').focus(), 60);
  },
  /* the panel follows the job you open in the app (you can still pick another one in the panel) */
  follow(force){
    const o = typeof openId!=='undefined' ? openId : null;
    if(o!==this.lastOpen){ this.lastOpen = o; if(o && o!==this.jobId){ this.jobId = o; this.fileSel = 'all'; force = true; } }
    if(force){ this.ctx(); if(this.state==='ready' && !this.msgs.length) this.draw(); }
  },
  close(){ if(!this.el) return; clearInterval(this._tick); this.el.classList.remove('open'); const b = document.getElementById('btnAssist'); if(b) b.classList.remove('on'); this.closeMenu(); },

  /* which screen the body shows */
  async view(){
    if(this.state==='ready' || this.state==='loading') return this.draw();
    if(this.gpuOk===null) await this.probe();
    if(!this.gpuOk){ this.state = 'nogpu'; return this.draw(); }
    const saved = localStorage.getItem('aa.model');
    if(saved && await this.cached(saved)){ this.start(saved); return; }     // downloaded before: start right away
    this.state = 'intro'; this.draw();
  },
  async probe(){
    try{
      if(!navigator.gpu){ this.gpuOk = false; this.gpuWhy = 'This browser has no WebGPU.'; return; }
      const a = await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
      if(!a){ this.gpuOk = false; this.gpuWhy = 'WebGPU is turned off or the graphics driver is blocked.'; return; }
      this.f16 = a.features.has('shader-f16'); this.gpuOk = true;
    }catch(e){ this.gpuOk = false; this.gpuWhy = e.message; }
  },
  modelId(key){ const m = this.MODELS.find(x=>x.key===key) || this.MODELS[0]; return `${m.base}-${this.f16 ? 'q4f16_1' : 'q4f32_1'}-MLC`; },
  async loadLib(){
    if(this.lib) return this.lib;
    this.lib = await import(this.u('sdk/webllm/web-llm.js'));
    return this.lib;
  },
  appConfig(lib){
    const list = this.MODELS.flatMap(m=>['q4f16_1','q4f32_1'].map(q=>`${m.base}-${q}-MLC`)).map(id=>{
      const p = lib.prebuiltAppConfig.model_list.find(x=>x.model_id===id);
      if(!p) return null;
      const lb = String(p.model_lib).split('/').pop();
      return Object.assign({}, p, {model_lib: this.u('sdk/webllm/libs/' + lb), overrides: Object.assign({}, p.overrides, {context_window_size: this.CTX})});
    }).filter(Boolean);
    return {model_list: list, useIndexedDBCache: false};
  },
  async cached(key){
    try{ const lib = await this.loadLib(); return await lib.hasModelInCache(this.modelId(key), this.appConfig(lib)); }catch(_){ return false; }
  },

  async start(key, quiet){
    this.modelKey = key; this.state = 'loading'; this.prog = {pct:0, text:'Starting…'}; this.err = null; if(!quiet) this.draw();
    try{
      const lib = await this.loadLib();
      const id = this.modelId(key), cfg = this.appConfig(lib);
      if(this.engine){ try{ await this.engine.unload(); }catch(_){} }
      if(this.worker){ try{ this.worker.terminate(); }catch(_){} }
      const worker = this.worker = new Worker(this.u('sdk/webllm/worker.js'), {type:'module'});
      this.engine = await lib.CreateWebWorkerMLCEngine(worker, id, {appConfig: cfg, initProgressCallback: r => this.progress(r)});
      localStorage.setItem('aa.model', key);
      this.state = 'ready'; if(!quiet) this.draw();
    }catch(e){
      console.warn('Action Assistant:', e);
      this.state = 'error'; this.err = this.why(e); if(!quiet) this.draw();
    }
  },
  why(e){
    const m = String(e && (e.message || e) || '');
    if(/quota|QuotaExceeded|storage/i.test(m)) return 'There isn\'t enough free browser storage for the model. Free some disk space, or pick the Standard model.';
    if(/fetch|network|Failed to fetch|NetworkError|load failed/i.test(m)) return 'The model download was blocked or interrupted. The download comes from huggingface.co; if your network blocks that site, ask IT to allow it. Press Try again to resume.';
    if(/device was lost|out of memory|OOM|allocate|maxStorageBuffer|limit/i.test(m)) return 'This computer\'s graphics chip ran out of memory. Try the Standard model, or close other tabs and try again.';
    return 'The assistant could not start: ' + m.slice(0, 220);
  },
  progress(r){
    const t = String(r.text || ''), mb = t.match(/(\d+(?:\.\d+)?)\s*MB fetched/i);
    const m = this.MODELS.find(x=>x.key===this.modelKey) || this.MODELS[0];
    let text;
    if(/Fetching param cache/i.test(t)) text = mb ? `Downloading the model · ${Math.round(+mb[1]).toLocaleString()} MB of ${m.size.replace('about ','~')}` : 'Downloading the model…';
    else if(/Loading model from cache/i.test(t)) text = 'Loading from this computer…';
    else if(/shader|compil/i.test(t)) text = 'Preparing the graphics chip (first time takes a minute)…';
    else if(/Finish/i.test(t)) text = 'Ready';
    else text = 'Starting…';
    this.prog = {pct: Math.max(0, Math.min(1, +r.progress || 0)), text};
    const b = this.el && this.el.querySelector('#aaProg');
    if(b){ b.querySelector('i').style.width = (this.prog.pct*100).toFixed(1) + '%'; this.el.querySelector('#aaProgT').textContent = text; this.el.querySelector('#aaProgN').textContent = Math.round(this.prog.pct*100) + '%'; }
  },

  /* ---------- drawing ---------- */
  draw(){
    if(!this.el) return;
    const B = this.el.querySelector('#aaBody'), form = this.el.querySelector('#aaForm');
    const st = this.state;
    form.classList.toggle('off', st!=='ready');
    this.el.querySelector('#aaQ').disabled = st!=='ready';
    if(st==='nogpu'){
      B.innerHTML = `<div class="aacard"><h5>This browser can't run the assistant</h5>
        <p>The assistant runs on this computer's graphics chip through WebGPU, and this browser doesn't offer it${this.gpuWhy ? ` (${this.h(this.gpuWhy)})` : ''}.</p>
        <ul><li>Use the current Google Chrome or Microsoft Edge on Windows or Mac.</li><li>If it still says this, check that hardware acceleration is on (Chrome: Settings › System).</li></ul>
        <p class="aamute">Meanwhile you can search the built-in guide:</p></div>${this.guideSearchUI()}`;
      return this.wireGuideSearch();
    }
    if(st==='intro' || st==='error'){
      const pick = this.pick || localStorage.getItem('aa.model') || 'std';
      B.innerHTML = `<div class="aacard aaintro">
        <h5>Ask about the app or a job's files</h5>
        <p>Action Assistant answers how-to questions about Action Project PRO and reads the PDFs, letters and recaps on a job. It runs completely inside this browser: nothing you type and no file it reads leaves this computer.</p>
        <div class="aaopts" role="radiogroup" aria-label="Model">${this.MODELS.map(m=>`
          <label class="aaopt ${pick===m.key?'on':''}"><input type="radio" name="aaM" value="${m.key}" ${pick===m.key?'checked':''}>
            <span><b>${m.name}</b><span>${m.note}</span></span><em>${m.size}</em></label>`).join('')}</div>
        <p class="aamute">One-time download from huggingface.co (public model files only, nothing is uploaded). After that it starts in seconds, even offline. It is a small model, so it is good at finding things and explaining steps, and weaker than cloud assistants at long reasoning and math.</p>
        ${st==='error' ? `<div class="aaerr" role="alert">${this.h(this.err)}</div>` : ''}
        <button class="btn primary aago" id="aaGo" type="button">${st==='error' ? 'Try again' : 'Download and start'}</button>
      </div>`;
      B.querySelectorAll('input[name=aaM]').forEach(r=>r.onchange=()=>{ this.pick = r.value; B.querySelectorAll('.aaopt').forEach(l=>l.classList.toggle('on', l.contains(r))); });
      B.querySelector('#aaGo').onclick = () => this.start(this.pick || pick);
      return;
    }
    if(st==='loading'){
      const p = this.prog || {pct:0, text:'Starting…'};
      B.innerHTML = `<div class="aacard"><h5>Setting up the assistant</h5>
        <div class="aaprog" id="aaProg" role="progressbar" aria-label="Download progress"><i style="width:${(p.pct*100).toFixed(1)}%"></i></div>
        <div class="aaprogt"><span id="aaProgT">${this.h(p.text)}</span><span id="aaProgN">${Math.round(p.pct*100)}%</span></div>
        <p class="aamute">You can close this panel and keep working; the download carries on. If it stops, open the panel again and it picks up where it left off.</p></div>
        <p class="aamute aapad">While it loads, search the guide:</p>${this.guideSearchUI()}`;
      return this.wireGuideSearch();
    }
    // ready: conversation
    if(!this.msgs.length){
      const j = this.job();
      const sug = j ? ['Summarize the files on this job', 'What material quotes are on this job, and their totals?', 'How do I make a quote letter?', 'How do I add a change order?']
                    : ['How do I start a new bid?', 'How do I turn an SV # into a job number?', 'How does the bond work?', 'What can a view-only login do?'];
      B.innerHTML = `<div class="aaempty"><p>Ask in plain words. ${j ? `Questions about files read <b>${this.h(this.jobLabel(j))}</b>.` : 'Pick a job above to ask about its files.'}</p>
        <div class="aasug">${sug.map(s=>`<button type="button" class="aachip">${this.h(s)}</button>`).join('')}</div></div>`;
      B.querySelectorAll('.aachip').forEach(b=>b.onclick=()=>{ this.el.querySelector('#aaQ').value = b.textContent; this.submit(); });
      return;
    }
    B.innerHTML = this.msgs.map((m,i)=>this.msgHTML(m,i)).join('');
    B.scrollTop = B.scrollHeight;
  },
  msgHTML(m, i){
    if(m.role==='user') return `<div class="aamsg me"><div class="aabub">${this.h(m.text).replace(/\n/g,'<br>')}</div></div>`;
    const src = (m.src||[]).length ? `<div class="aasrc">${m.src.map(s=>`<span title="${this.h(s.full||s.t)}">${this.h(s.t)}</span>`).join('')}</div>` : '';
    return `<div class="aamsg ai" data-i="${i}"><div class="aabub">${m.status ? `<div class="aastat"><span class="aadot"></span>${this.h(m.status)}</div>` : ''}${this.md(m.text)}${m.done===false && m.text ? '<span class="aacaret"></span>' : ''}</div>${src}</div>`;
  },
  /* small, safe markdown: bold, inline code, bullet and numbered lists, paragraphs */
  md(t){
    t = String(t||'').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();
    if(!t) return '';
    const lines = this.h(t).split(/\n/), out = []; let list = null;
    const inl = s => s.replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/(^|\W)\*([^*\n]+)\*(?=\W|$)/g,'$1<i>$2</i>');
    for(const raw of lines){
      const l = raw.trim(), b = l.match(/^[-*•]\s+(.*)/), n = l.match(/^(\d+)[.)]\s+(.*)/);
      if(b || n){ const tag = b ? 'ul' : 'ol'; if(!list || list.tag!==tag){ if(list) out.push(`</${list.tag}>`); list = {tag}; out.push(`<${tag}>`); } out.push(`<li>${inl((b||n)[b?1:2])}</li>`); continue; }
      if(list){ out.push(`</${list.tag}>`); list = null; }
      if(!l){ continue; }
      const hd = l.match(/^#{1,4}\s+(.*)/);
      out.push(hd ? `<p><b>${inl(hd[1])}</b></p>` : `<p>${inl(l)}</p>`);
    }
    if(list) out.push(`</${list.tag}>`);
    return out.join('');
  },
  update(i){
    const B = this.el.querySelector('#aaBody'), node = B.querySelector(`.aamsg[data-i="${i}"]`);
    const near = B.scrollHeight - B.scrollTop - B.clientHeight < 80;
    if(node) node.outerHTML = this.msgHTML(this.msgs[i], i); else this.draw();
    if(near) B.scrollTop = B.scrollHeight;
  },

  /* ---------- the job and files row ---------- */
  job(){ return this.jobId ? Store.get(this.jobId) : null; },
  jobLabel(j){ const id = typeof jid==='function' ? jid(j) : (j.sv||''); return (id ? String(id).toUpperCase() + ' · ' : '') + (j.name || 'Untitled job'); },
  files(j){
    if(!j) return [];
    const L = [];
    (j.quotePdfs||[]).forEach(e=>L.push({key:'q:'+(e.id||e.path||e.name), e, name:e.name||'Quote.pdf', kind:'Material quote'}));
    (typeof docsOf==='function' ? docsOf(j) : (j.docFiles||[])).forEach(e=>L.push({key:'d:'+(e.id||e.path||e.name), e, name:e.name||'Document', kind: e.kind==='letter' ? 'Letter' : e.kind==='recap' ? 'Recap' : e.kind==='rfi' ? 'RFI' : e.kind==='foreman' ? "Foreman's report" : 'File'}));
    const base = n => n.replace(/\.[^.]+$/,'').toLowerCase();
    return L.filter(f=>/\.(pdf|docx|xlsx|xlsm)$/i.test(f.name))
      .filter(f=>!/\.docx$/i.test(f.name) || !L.some(o=>/\.pdf$/i.test(o.name) && base(o.name)===base(f.name)));   // a letter saved as PDF + Word: read the PDF once
  },
  ctx(){
    if(!this.el) return;
    const C = this.el.querySelector('#aaCtx'), J = Store.jobs.slice().sort((a,b)=>(a.name||'').localeCompare(b.name||''));
    const j = this.job(), F = this.files(j);
    const kids = id => J.filter(x=>x.parentId===id);
    const opt = x => `<option value="${this.h(x.id)}" ${x.id===this.jobId?'selected':''}>${this.h(this.jobLabel(x))}</option>`;
    const tops = J.filter(x=>!x.parentId || !Store.get(x.parentId));
    C.innerHTML = `
      <label class="aasel"><span>Job</span><select id="aaJob"><option value="">No job (app questions only)</option>${tops.map(x=>opt(x) + kids(x.id).map(k=>`<option value="${this.h(k.id)}" ${k.id===this.jobId?'selected':''}>   ↳ ${this.h(this.jobLabel(k))}</option>`).join('')).join('')}</select></label>
      <label class="aasel"><span>Read</span><select id="aaFiles" ${!F.length && !this.local.length ? 'disabled' : ''}>
        ${F.length || this.local.length ? `<option value="all">All files (${F.length + this.local.length})</option>` : '<option>No files</option>'}
        ${F.map(f=>`<option value="${this.h(f.key)}" ${this.fileSel===f.key?'selected':''}>${this.h(f.name)}</option>`).join('')}
        ${this.local.map(f=>`<option value="${this.h(f.key)}" ${this.fileSel===f.key?'selected':''}>${this.h(f.name)} (this computer)</option>`).join('')}
        <option value="none" ${this.fileSel==='none'?'selected':''}>Don't read files</option></select></label>
      <button class="aaib aaclip" id="aaAdd" type="button" title="Read a PDF from this computer (stays on this computer)">${this.ICON.clip}</button>
      <input type="file" id="aaPick" accept="application/pdf,.pdf,.docx,.xlsx,.xlsm" multiple hidden>`;
    C.querySelector('#aaJob').onchange = e => { this.jobId = e.target.value; this.fileSel = 'all'; this.ctx(); if(this.state==='ready' && !this.msgs.length) this.draw(); };
    const fs = C.querySelector('#aaFiles'); fs.onchange = e => { this.fileSel = e.target.value; };
    if(this.fileSel!=='all' && this.fileSel!=='none' && ![...F, ...this.local].some(f=>f.key===this.fileSel)) this.fileSel = 'all';
    C.querySelector('#aaAdd').onclick = () => C.querySelector('#aaPick').click();
    C.querySelector('#aaPick').onchange = e => { this.addLocal([...e.target.files]); e.target.value = ''; };
  },
  addLocal(files){
    const ok = files.filter(f=>/\.(pdf|docx|xlsx|xlsm)$/i.test(f.name));
    if(!ok.length){ if(typeof toast==='function') toast('Drop a PDF, Word or Excel file.'); return; }
    ok.forEach(f=>{ const key = 'l:' + f.name + ':' + f.size + ':' + f.lastModified; if(!this.local.some(x=>x.key===key)) this.local.push({key, file:f, name:f.name, kind:'From this computer', local:true}); });
    this.fileSel = this.local[this.local.length-1].key;
    this.ctx();
    if(typeof toast==='function') toast(`${ok.length===1 ? ok[0].name : ok.length + ' files'} ready to read. Nothing is uploaded.`);
  },

  /* ---------- menu ---------- */
  menu(btn){
    if(this.el.querySelector('.aamenu')) return this.closeMenu();
    const m = document.createElement('div'); m.className = 'aamenu'; m.setAttribute('role','menu');
    const cur = this.MODELS.find(x=>x.key===this.modelKey);
    m.innerHTML = `<div class="aamh">Model${cur ? `: <b>${cur.name}</b>` : ''}</div>
      ${this.MODELS.filter(x=>x.key!==this.modelKey).map(x=>`<button type="button" role="menuitem" data-k="${x.key}">Switch to ${x.name} <em>${x.size}</em></button>`).join('')}
      <button type="button" role="menuitem" data-a="clear">Clear this conversation</button>
      <button type="button" role="menuitem" data-a="del" class="dz">Remove downloaded models</button>`;
    this.el.querySelector('.aahd').appendChild(m);
    m.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{ this.closeMenu(); if(this.busy) return; this.msgs = []; this.start(b.dataset.k); });
    m.querySelector('[data-a=clear]').onclick = () => { this.closeMenu(); if(this.busy) return; this.msgs = []; this.draw(); };
    m.querySelector('[data-a=del]').onclick = async () => {
      this.closeMenu(); if(this.busy) return;
      if(typeof askSure==='function' && !(await askSure('Remove the downloaded models?', 'This frees the space they use in this browser. The next time you open the assistant it downloads again.', 'Remove'))) return;
      try{ const lib = await this.loadLib(), cfg = this.appConfig(lib);
        if(this.engine){ try{ await this.engine.unload(); }catch(_){} this.engine = null; }
        for(const x of cfg.model_list) try{ await lib.deleteModelAllInfoInCache(x.model_id, cfg); }catch(_){}
        localStorage.removeItem('aa.model'); this.state = 'intro'; this.msgs = []; this.draw(); if(typeof toast==='function') toast('Downloaded models removed.');
      }catch(e){ if(typeof toast==='function') toast('Could not remove them: ' + e.message); }
    };
    setTimeout(()=>document.addEventListener('pointerdown', this._out = e=>{ if(!m.contains(e.target) && e.target!==btn) this.closeMenu(); }), 0);
  },
  closeMenu(){ const m = this.el && this.el.querySelector('.aamenu'); if(m) m.remove(); if(this._out){ document.removeEventListener('pointerdown', this._out); this._out = null; } },

  /* ---------- guide search (works without the model) ---------- */
  guideSearchUI(){ return `<div class="aags"><input id="aaGQ" type="search" placeholder="Search the guide, for example change order" aria-label="Search the guide"><div id="aaGR" class="aagr"></div></div>`; },
  wireGuideSearch(){
    const q = this.el.querySelector('#aaGQ'), R = this.el.querySelector('#aaGR'); if(!q) return;
    const run = () => {
      const hits = q.value.trim() ? this.rank(q.value, AA_GUIDE.map(g=>({g, text: g.t + ' ' + g.k + ' ' + g.x, title: g.t + ' ' + g.k}))).filter(x=>x.s>0).slice(0,3)
                                  : AA_GUIDE.slice(0,0).map(g=>({d:{g}}));
      R.innerHTML = hits.map(x=>`<details class="aagi"><summary>${this.h(x.d.g.t)}</summary>${this.md(x.d.g.x)}</details>`).join('') || (q.value.trim() ? '<p class="aamute">Nothing in the guide matches that.</p>' : '');
      const f = R.querySelector('details'); if(f) f.open = true;
    };
    q.oninput = run;
  },

  /* ---------- search (simple keyword ranking) ---------- */
  STOP: new Set('a an and are as at be by can do does for from has have how i if in is it its me my of on or our should so that the their them then there these this to us was we what when where which who why will with you your about into any get got would could please tell show give make made need want find know there here just also more most some than too very job jobs file files'.split(' ')),
  SYN: {co:'change', cor:'change', po:'order', pdf:'file', doc:'file', docx:'letter', proposal:'letter', xlsx:'recap', excel:'recap', spreadsheet:'recap', sov:'schedule', payapp:'pay', invoice:'pay', boss:'view', price:'total', cost:'total', amount:'total', delete:'deleted', remove:'deleted', number:'number', vendor:'supplier'},
  stem(w){ w = w.toLowerCase(); if(this.SYN[w]) w = this.SYN[w]; if(w.length>4) w = w.replace(/(ings|ing|edly|ed|es|s)$/,''); return w; },
  terms(s){ return String(s||'').toLowerCase().replace(/[^a-z0-9#$.\- ]+/g,' ').split(/\s+/).map(w=>w.replace(/^[.\-]+|[.\-]+$/g,'')).filter(w=>w.length>1 && !this.STOP.has(w)).map(w=>this.stem(w)); },
  /* BM25-ish: docs = [{text, title}] -> [{d, s}] sorted */
  rank(q, docs){
    const qt = [...new Set(this.terms(q))]; if(!qt.length) return docs.map(d=>({d, s:0}));
    const T = docs.map(d=>{ const t = this.terms(d.text), tf = new Map(); t.forEach(w=>tf.set(w, (tf.get(w)||0)+1)); return {tf, n:t.length, title:new Set(this.terms(d.title||''))}; });
    const avg = T.reduce((a,x)=>a+x.n,0) / Math.max(1, T.length), N = docs.length;
    const idf = w => { const df = T.filter(x=>x.tf.has(w)).length; return Math.log(1 + (N - df + .5) / (df + .5)); };
    return docs.map((d,i)=>{ const x = T[i]; let s = 0;
      for(const w of qt){ const f = x.tf.get(w) || 0; if(f) s += idf(w) * (f * 2.2) / (f + 1.2 * (.25 + .75 * x.n / Math.max(1, avg))); if(x.title.has(w)) s += 1.6 * idf(w); }
      return {d, s}; }).sort((a,b)=>b.s-a.s);
  },

  /* ---------- reading files (all on this computer) ---------- */
  idb(){ return this._db || (this._db = new Promise((ok, no)=>{ const r = indexedDB.open('aa-text', 1); r.onupgradeneeded = () => r.result.createObjectStore('t'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); },
  async getT(k){ try{ const db = await this.idb(); return await new Promise(ok=>{ const r = db.transaction('t').objectStore('t').get(k); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); }catch(_){ return null; } },
  async putT(k, v){ try{ const db = await this.idb(); db.transaction('t','readwrite').objectStore('t').put(v, k); }catch(_){} },
  cacheKey(f){ const e = f.e || {}; return f.local ? f.key : ['v2', e.path || e.url || f.name, e.size || '', e.at || ''].join('|'); },
  async bytesOf(f){
    if(f.local) return new Uint8Array(await f.file.arrayBuffer());
    return await LetterView.bytes({entry: f.e, name: f.name});
  },
  /* -> [{p: page or sheet label, text}] */
  async textOf(f, say){
    const k = this.cacheKey(f);
    if(this.texts.has(k)) return this.texts.get(k);
    const hit = await this.getT(k); if(hit){ this.texts.set(k, hit); return hit; }
    say(`Getting ${f.name}…`);
    const u8 = await this.bytesOf(f), x = (f.name.match(/\.([a-z0-9]+)$/i)||[])[1].toLowerCase();
    let pages = [];
    if(x==='pdf') pages = await this.pdfText(u8, f.name, say);
    else if(x==='docx') pages = await this.docxText(u8);
    else pages = await this.xlsxText(u8);
    pages = pages.filter(p=>p.text && p.text.trim());
    this.texts.set(k, pages); this.putT(k, pages);
    return pages;
  },
  async pdfText(u8, name, say){
    const lib = await LetterView.lib();
    const doc = await lib.getDocument({data: u8.slice(), standardFontDataUrl: this.u('sdk/pdfjs/standard_fonts/')}).promise;
    const out = [], scans = [];
    try{
      const n = Math.min(doc.numPages, 60);
      for(let i=1; i<=n; i++){
        const pg = await doc.getPage(i), tc = await pg.getTextContent();
        // rebuild lines from text items (same y = same line)
        let last = null, line = [], lines = [];
        for(const it of tc.items){ if(!('str' in it)) continue; const y = Math.round(it.transform[5]);
          if(last!==null && Math.abs(y-last) > 2){ lines.push(line.join(' ')); line = []; }
          if(it.str.trim()) line.push(it.str.trim()); last = y; }
        if(line.length) lines.push(line.join(' '));
        const t = lines.map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n');
        out.push({p: 'page ' + i, text: t});
        if(t.replace(/\s/g,'').length < 40) scans.push(i);
      }
      // scanned pages: read them with text recognition, on this computer
      const MAXOCR = 12;
      for(const [n2, i] of scans.slice(0, MAXOCR).entries()){
        say(`Reading scanned page ${i} of ${name} (${n2+1} of ${Math.min(scans.length, MAXOCR)})…`);
        try{ out[i-1].text = (out[i-1].text ? out[i-1].text + '\n' : '') + await this.ocrPage(await doc.getPage(i)); out[i-1].ocr = true; }
        catch(e){ console.warn('OCR', e); }
      }
    } finally { doc.destroy(); }
    return out;
  },
  async ocrPage(pg){
    if(!this.ocr){
      if(!window.Tesseract) await new Promise((ok, no)=>{ const s = document.createElement('script'); s.src = this.u('sdk/ocr/tesseract.min.js'); s.onload = ok; s.onerror = () => no(new Error('Could not load text recognition')); document.head.appendChild(s); });
      this.ocr = await Tesseract.createWorker('eng', 1, {workerPath: this.u('sdk/ocr/worker.min.js'), corePath: this.u('sdk/ocr/'), langPath: this.u('sdk/ocr/'), gzip: true});
    }
    const vp1 = pg.getViewport({scale:1}), sc = Math.min(2.5, 2200 / Math.max(vp1.width, vp1.height)), vp = pg.getViewport({scale: sc});
    const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await pg.render({canvasContext: g, viewport: vp}).promise;
    const r = await this.ocr.recognize(c);
    c.width = c.height = 0;
    return String(r.data.text || '').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();
  },
  async docxText(u8){
    const ents = Zip.read(u8), d = ents.find(x=>x.name==='word/document.xml'); if(!d) return [];
    const xml = await Zip.text(d);
    const t = xml.replace(/<w:tab\/>/g,'\t').replace(/<w:br\/>/g,'\n').replace(/<\/w:p>/g,'\n').replace(/<\/w:tc>/g,' | ').replace(/<[^>]+>/g,'');
    return [{p:'letter', text: XLCalc.unesc(t).replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n').trim()}];
  },
  async xlsxText(u8){
    // works out every formula (same engine as Import recap), so totals read right even when Excel saved no values
    const ents = Zip.read(u8), {map} = await XL.sheets(ents), get = n => ents.find(x=>x.name===n);
    const names = (map[RECAP_RC] ? [RECAP_RC, RECAP_ML] : Object.keys(map)).filter(n=>map[n]).slice(0, 4);
    const sheets = {}; for(const [n, e] of Object.entries(map)) if(e) sheets[n] = {xml: await Zip.text(e)};
    const sstE = get('xl/sharedStrings.xml');
    let calc = true; try{ XLCalc.run(sheets, sstE ? await Zip.text(sstE) : ''); }catch(_){ calc = false; }
    const sst = calc ? null : XLCalc.sst(sstE ? await Zip.text(sstE) : '');
    const out = [];
    for(const n of names){
      const cells = calc ? XLCalc.book.get(n.toLowerCase()).cells : XLCalc.cells(sheets[n].xml, sst), rows = new Map();
      for(const [ref, c] of cells){ let v = calc ? XLCalc.get(n, ref) : c.v; if(v==null || v==='' || typeof v==='object' || v===0) continue;
        if(typeof v==='number') v = Math.abs(v) >= 1 ? (Math.round(v*100)/100).toLocaleString('en-US') : String(Math.round(v*10000)/10000);
        if(!rows.has(c.row)) rows.set(c.row, []); rows.get(c.row).push([c.col, String(v).trim()]); }
      const lines = [...rows.entries()].sort((a,b)=>a[0]-b[0]).map(([r, L])=>L.sort((a,b)=>a[0]-b[0]).map(x=>x[1]).filter(Boolean).join(' | ')).filter(s=>/[a-z]/i.test(s) && s.length > 3);
      for(let i=0; i<lines.length; i+=40) out.push({p: `${n} rows`, text: lines.slice(i, i+40).join('\n')});
    }
    return out;
  },
  chunks(f, pages){
    const out = [];
    for(const pg of pages){
      const t = pg.text; let i = 0;
      while(i < t.length){ let e = Math.min(t.length, i + 900);
        if(e < t.length){ const nl = t.lastIndexOf('\n', e); if(nl > i + 400) e = nl; }
        out.push({f, p: pg.p, ocr: pg.ocr, text: t.slice(i, e).trim(), title: f.name.replace(/[_\-.]+/g,' ') + ' ' + (f.kind||'') + ' ' + pg.p}); i = e; }
    }
    return out.filter(c=>c.text);
  },

  /* ---------- facts about the job (from the app's data, on this computer) ---------- */
  jobFacts(j){
    const m = n => typeof money==='function' ? money(n) : '$' + Math.round(+n||0).toLocaleString();
    const t = typeof totals==='function' ? totals(j) : null, P = j.parentId ? Store.get(j.parentId) : null, kids = Store.jobs.filter(x=>x.parentId===j.id);
    const L = [`Job: ${j.name || 'Untitled'}`, `SV #: ${j.sv || 'none yet'}${j.jobNo ? ` · Job #: ${j.jobNo}` : ''}`,
      `Status: ${j.bidStatus}${j.completedDate ? ' (completed ' + j.completedDate + ')' : ''} · P&P bond: ${j.federal ? 'on' : 'off'} · Priority: ${j.priority} · Estimate status: ${j.estStatus}`,
      `Bid total: ${m(j.bidTotal)}`];
    if(P) L.push(`This is a change order on: ${P.name} (${jid(P)})`);
    if(j.recapLocation) L.push(`Location: ${j.recapLocation}`);
    if(j.recapDesc) L.push(`Description: ${String(j.recapDesc).slice(0, 200)}`);
    const d = [['Start', j.startDate], ['Sent', j.sentDate], ['Awarded', j.awardDate]].filter(x=>x[1]).map(x=>x[0] + ' ' + x[1]).join(' · '); if(d) L.push('Dates: ' + d);
    if(kids.length) L.push('Change orders: ' + kids.map((k,i)=>`CO ${i+1} ${k.name || ''} ${m(k.bidTotal)} (${k.bidStatus})`).join('; '));
    if(t && j.bidStatus==='Awarded') L.push(`Revised total ${m(t.revised)} · material ${m(t.mat)} · labor ${m(t.lab)} (${Math.round(t.lh)} h) · hotel & per diem ${m(t.trav)}${t.bond ? ' · bond ' + m(t.bond) : ''} · remaining ${m(t.remaining)}`);
    try{ const b = bidBuild(j); if(b && b.suggested) L.push(`Bid builder: material ${m(b.matPrice)}, labor & expenses ${m(b.labExpPrice)}, subcontracts ${m(b.subPrice)}, bond ${m(b.bond ? b.bond.total : 0)}, total price with bond ${m(b.suggested)}`); }catch(_){}
    if((j.quotePdfs||[]).length) L.push('Material quote PDFs: ' + j.quotePdfs.slice(0, 15).map(q=>`${q.supplier || ''} ${q.docType || ''} ${q.docNo ? '#' + q.docNo : ''} ${+q.total ? m(q.total) : ''} (${q.name})`.replace(/\s+/g,' ').trim()).join('; '));
    if((j.materials||[]).length) L.push(`Material orders: ${j.materials.length} lines, ${m(j.materials.reduce((a,x)=>a+(+x.cost||0),0))}`);
    if((j.revisions||[]).length) L.push(`Saved revisions: ${j.revisions.length}`);
    const D = typeof docsOf==='function' ? docsOf(j) : (j.docFiles||[]); if(D.length) L.push('Saved files: ' + D.slice(0, 20).map(e=>e.name).join('; '));
    if(j.notes) L.push('Notes: ' + String(j.notes).slice(0, 300));
    return L.join('\n');
  },
  jobsOverview(){
    const m = n => typeof money==='function' ? money(n) : '$' + Math.round(+n||0);
    const J = Store.jobs.filter(j=>!j.parentId);
    const by = k => J.filter(j=>j.bidStatus===k);
    const head = ['Estimating','Bid Sent','Awarded','Lost','No Bid'].map(k=>`${k}: ${by(k).length} (${m(by(k).reduce((a,j)=>a+(+j.bidTotal||0),0))})`).join(' · ');
    const act = J.filter(j=>['Estimating','Bid Sent','Awarded'].includes(j.bidStatus)).sort((a,b)=>(b.startDate||'').localeCompare(a.startDate||'')).slice(0, 40);
    return `All jobs by status: ${head}\nActive jobs (newest first):\n` + act.map(j=>`${jid(j) || 'no SV #'} | ${j.name} | ${j.bidStatus} | ${m(j.bidTotal)}`).join('\n');
  },
  findJob(q){
    const n = s => String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    const Q = n(q); if(Q.length < 4) return null;
    return Store.jobs.find(j=>(j.sv && Q.includes(n(j.sv))) || (j.jobNo && n(j.jobNo).length>=4 && Q.includes(n(j.jobNo))))
      || Store.jobs.filter(j=>j.name && j.name.length>=5).find(j=>q.toLowerCase().includes(j.name.toLowerCase()));
  },

  /* ---------- asking ---------- */
  role(){
    if(typeof Cloud==='undefined' || !Cloud.on) return {label:'this computer\'s copy', view:false};
    if(Cloud.role==='owner') return {label:'Owner', view:false};
    const r = ROLES[roleKey(Cloud.role)] || {}; return {label: r.label || 'Member', view: r.edit==='none', pm: r.edit==='pm'};
  },
  system(){
    const r = this.role();
    return `You are Action Assistant, the help assistant built into Action Project PRO, the bid and job tracking web app of Action Electrical & Mechanical Contractors (commercial plumbing). Today is ${new Date().toLocaleDateString('en-US',{month:'long', day:'numeric', year:'numeric'})}.
Rules:
- Answer only from the CONTEXT in the message (app guide, job facts, file text). If the answer isn't there, say you don't know and say where in the app to look. Never make up prices, quantities, dates, names or steps.
- Copy numbers exactly as they appear in the context. Don't add or multiply numbers unless asked; if you do, show the math.
- Be short: a few sentences, or numbered steps for how-to questions. Put button and menu names in **bold** exactly as the guide spells them.
- When the question is about a file (quote letter, recap, quote, PDF), answer from that file's own text. Job facts come from the app and can differ from a file; say which one a number comes from.
- When you use a file, name it (and the page).
- You can't click, change, send or save anything in the app; you only explain.
- The person asking is signed in as: ${r.label}.${r.view ? ' This account is view only: it can look at everything but cannot change anything. If they ask how to change something, give the steps and say someone with edit access has to do it.' : r.pm ? ' This account can edit the Project Manager page only.' : ''}`;
  },
  wantsFiles(q){ return /\b(file|pdf|quote|quotes|letter|recap|scope|price|priced|total|cost|qty|quantity|material|supplier|vendor|item|part|page|document|drawing|spec|summar|what does|what's in|whats in|says|lead time|delivery|exclusion|clarification|rfi)\w*/i.test(q); },
  wantsAll(q){ return /\b(summar|overview|what('?s| is) in|what are (these|the) files|go through|list (all|the)|read (it|this|them))/i.test(q); },
  wantsList(q){ return /\b(how many|which (jobs|bids)|list (of )?(jobs|bids)|all (jobs|bids)|pipeline|backlog|biggest|largest|open bids|pending bids|awarded jobs|bids sent|lost bids)\b/i.test(q); },
  submit(){
    const ta = this.el.querySelector('#aaQ'), q = ta.value.trim();
    if(!q || this.busy || this.state!=='ready') return;
    ta.value = ''; ta.style.height = 'auto';
    this.ask(q);
  },
  async ask(q){
    if(this.state!=='ready' || !this.engine) return;
    this.busy = true; this.setSend();
    this.msgs.push({role:'user', text:q});
    const i = this.msgs.push({role:'ai', text:'', status:'Looking it up…', done:false, src:[]}) - 1;
    this.draw();
    const say = s => { this.msgs[i].status = s; this.update(i); };
    try{
      const {context, src} = await this.gather(q, say);
      this.msgs[i].src = src;
      say('Thinking…');
      const hist = [];
      for(const m of this.msgs.slice(0, -2).slice(-4)) hist.push({role: m.role==='user' ? 'user' : 'assistant', content: String(m.text).slice(0, 600)});
      const msgs = [{role:'system', content:this.system()}, ...hist, {role:'user', content:`CONTEXT\n${context || '(nothing found)'}\n\nQUESTION\n${q}`}];
      try{ await this.generate(msgs, i, say); }
      catch(e){
        if(!/disposed|ModelNotLoaded|not loaded|device (was )?lost|GPUDevice|Instance dropped/i.test(e.message||'')) throw e;
        say('Restarting the assistant…');
        const key = this.modelKey; this.engine = null; await this.start(key, true);
        if(this.state!=='ready') throw new Error(this.err || 'The assistant could not restart.');
        say('Thinking…'); await this.generate(msgs, i, say);
      }
    }catch(e){
      console.warn('Action Assistant:', e);
      this.msgs[i].status = ''; this.msgs[i].done = true;
      this.msgs[i].text = /context window|prompt tokens|exceed/i.test(e.message||'') ? 'That question pulled in too much text for this model. Pick one file in **Read**, or ask something narrower.'
        : /device (was )?lost|GPUDevice/i.test(e.message||'') ? 'The graphics chip reset. Close the panel and open it again to restart the assistant.'
        : 'Something went wrong: ' + (e.message || e);
      if(/device (was )?lost|GPUDevice/i.test(e.message||'')){ this.state = 'intro'; this.engine = null; }
    }
    this.busy = false; this.setSend(); this.update(i);
  },
  async generate(msgs, i, say){
    let text = '', first = true;
    // if the graphics chip stalls (no first word after 3 minutes), stop instead of waiting forever
    let slow = false; const dog = setTimeout(()=>{ if(first){ slow = true; this.stop(); } }, 180000);
    const stream = await this.engine.chat.completions.create({messages: msgs, stream: true, temperature: 0.2, top_p: 0.9, max_tokens: 700, extra_body: {enable_thinking: false}});
    try{ for await (const ch of stream){
      const d = ch.choices && ch.choices[0] && ch.choices[0].delta && ch.choices[0].delta.content;
      if(!d) continue;
      text += d; if(first){ this.msgs[i].status = ''; first = false; }
      this.msgs[i].text = text; this.update(i);
    } } finally { clearTimeout(dog); }
    if(slow && !text) throw new Error('This computer\'s graphics chip did not answer in time. Try the Standard model, close other heavy tabs, or ask a shorter question.');
    this.msgs[i].text = text.replace(/<think>[\s\S]*?<\/think>/g,'').trim() || 'I don\'t have an answer for that.';
    this.msgs[i].done = true; this.msgs[i].status = '';
  },
  stop(){ if(this.engine && this.busy) try{ this.engine.interruptGenerate(); }catch(_){} },
  setSend(){ const b = this.el.querySelector('#aaSend'); b.innerHTML = this.busy ? this.ICON.stop : this.ICON.send; b.title = this.busy ? 'Stop' : 'Send (Enter)'; b.classList.toggle('stop', this.busy); },

  /* pick what the model gets to read for this question */
  async gather(q, say){
    let budget = this.CTX_CHARS; const parts = [], src = [];
    const add = (label, text, s) => { if(budget < 200) return false; const t = text.length > budget ? text.slice(0, budget) + ' …' : text; parts.push(`[${label}]\n${t}`); budget -= t.length + label.length + 4; if(s) src.push(s); return true; };
    // which job: the one picked, or one named in the question
    let j = this.job();
    if(!j){ const named = this.findJob(q); if(named) j = named; }
    const fileQ = this.wantsFiles(q), allQ = this.wantsAll(q);
    // app guide
    const G = this.rank(q, AA_GUIDE.map(g=>({g, text: g.t + ' ' + g.k + ' ' + g.x, title: g.t + ' ' + g.k})));
    const top = G[0] ? G[0].s : 0;
    const guide = G.filter((x,n)=>x.s > 1.5 && x.s >= top * 0.45).slice(0, fileQ && j ? 1 : 3);
    if(guide.length && (!fileQ || !j || /\bhow\b|\bwhere\b|\bwhat does .* do\b|\bcan i\b|\bbutton\b/i.test(q))){
      for(const x of guide) add('App guide: ' + x.d.g.t, x.d.g.x, {t:'Guide: ' + x.d.g.t});
    }
    if(this.wantsList(q)) add('Jobs in the app', this.jobsOverview(), {t:'Job list'});
    const facts = j ? this.jobFacts(j) : '', factsFirst = !this.wantsFiles(q);
    if(j && factsFirst) add('Job facts from the app: ' + this.jobLabel(j), facts);
    if(j && !factsFirst) budget -= facts.length + 60;   // keep room: added after the file text
    // files
    if(this.fileSel!=='none' && (fileQ || allQ || this.fileSel!=='all' || !guide.length)){
      let F = this.files(j).concat(this.local);
      if(this.fileSel!=='all') F = F.filter(f=>f.key===this.fileSel);
      if(F.length && !this.local.length && typeof JobDocs!=='undefined' && !JobDocs.avail()) F = [];
      const C = [], bad = [];
      for(const [n, f] of F.entries()){
        say(F.length > 1 ? `Reading files (${n+1} of ${F.length})…` : `Reading ${f.name}…`);
        try{ C.push(...this.chunks(f, await this.textOf(f, say))); }
        catch(e){ bad.push(f.name + ': ' + (e.message || e)); }
      }
      if(bad.length) add('Files that could not be read', bad.join('\n'));
      if(C.length){
        let pick;
        if(allQ){ // a bit of every file, in order
          const per = Math.max(500, Math.floor(budget / Math.max(1, new Set(C.map(c=>c.f)).size)));
          pick = []; const seen = new Map();
          for(const c of C){ const u = seen.get(c.f) || 0; if(u < per){ pick.push(Object.assign({}, c, {text: c.text.slice(0, per - u)})); seen.set(c.f, u + c.text.length); } }
        } else {
          const R = this.rank(q + ' ' + (j ? j.name : ''), C).filter(x=>x.s > 0);
          pick = (R.length ? R.map(x=>x.d) : C.slice(0, 3)).slice(0, 8);
        }
        for(const c of pick){ if(!add(`File: ${c.f.name}, ${c.p}${c.ocr ? ' (scanned, read by text recognition)' : ''}`, c.text)) break;
          const nm = c.f.name.replace(/\.[^.]+$/,''), s = `${nm.length > 34 ? nm.slice(0, 16) + '…' + nm.slice(-16) : nm} · ${c.p}`; if(!src.some(x=>x.t===s)) src.push({t: s, full: c.f.name}); }
      }
    }
    if(j && !factsFirst){ budget += facts.length + 60; add('Job facts from the app (not from the files): ' + this.jobLabel(j), facts); }
    return {context: parts.join('\n\n'), src: src.slice(0, 4)};
  }
};
AA.init();
