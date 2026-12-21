import type { ImportFieldDescriptor, ImportKind } from '@/features/imports/types'
import { MAX_FILE_BYTES, MAX_ROWS, SESSION_TTL_HOURS } from '@/features/imports/constants'
import { UNIT_COPY } from '@/features/products/unitCopy'

/**
 * Every user-facing string in the import flow, in one file.
 *
 * It is centralised because the copy rules (spec §9.6) are the kind of discipline that decays
 * the moment strings live next to the markup:
 *
 *  1. A column name is never the subject of a sentence the user reads. `stock_unit` is a
 *     wire key; "Stock unit" is a label; "We don't recognise “KGS” as a stock unit for Garri
 *     25kg. Did you mean Kilogram (kg)?" is the sentence. `fieldLabel()` exists so no component
 *     is ever tempted to print the key.
 *  2. No UUID is ever rendered. Anywhere. Not for a supplier, a product, a user, or an upload.
 *  3. Every bulk affordance says its count. "Fix all 12" beats "Fix all".
 *  4. The words "escrow", "session", "staging" and "batch" appear nowhere — not in a tooltip,
 *     not in an aria-label. `assertCopyIsClean()` below enforces this in development.
 *  5. One name per concept. `UNIT_UX_CONTRACT.md` §1 locks the words for stock unit, pack, entry
 *     unit and supplier, and §7.5 makes it an acceptance criterion rather than a preference — so
 *     they are IMPORTED from `features/products/unitCopy`, never retyped, and the banned
 *     spellings are checked here alongside the four words above.
 *
 * The word for an uploaded file in this UI is "upload" or "import", and the thing the user is
 * in the middle of is "this import" or "this file" — never the fourth banned word.
 */

const numberFormatter = new Intl.NumberFormat('en-NG')

export function formatCount(value: number): string {
  return numberFormatter.format(value)
}

/** "1 row" / "4 rows" — plural agreement in one place. */
export function pluralRows(count: number): string {
  return `${formatCount(count)} ${count === 1 ? 'row' : 'rows'}`
}

/**
 * The verb that goes with `pluralRows`. "1 row name a supplier" is the kind of sentence that
 * makes a careful reader trust the rest of the screen slightly less, and every one of these
 * headings is built from a count that is genuinely 1 some of the time.
 */
function rowsVerb(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural
}

/**
 * "9.4 MB" / "312 KB". A 200 KB spreadsheet rounded to "0.2 MB" reads like a rounding error and
 * "0 MB" — which is what a small .csv produced — reads like a broken file, so anything under a
 * megabyte is quoted in the unit it is actually measured in.
 */
export function formatMegabytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  const mb = bytes / (1024 * 1024)
  return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`
}

/**
 * The only sanctioned way to turn a field key into something a person reads.
 * Falls back to a de-underscored, sentence-cased key so an unknown field still never renders
 * as `low_stock_alert_at`.
 */
export function fieldLabel(fields: ImportFieldDescriptor[], key: string): string {
  const found = fields.find((field) => field.key === key)
  if (found) return found.label
  const words = key.replace(/_/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function fieldLabels(fields: ImportFieldDescriptor[], keys: string[]): string {
  const labels = keys.map((key) => fieldLabel(fields, key))
  if (labels.length <= 1) return labels[0] ?? ''
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
}

export const KIND_COPY: Record<ImportKind, { title: string; shortTitle: string }> = {
  PRODUCT_CATALOG: { title: 'Add products', shortTitle: 'Products' },
  STOCK_IN: { title: 'Record stock you received', shortTitle: 'Stock received' },
}


export const copy = {
  chooser: {
    title: 'What are you importing?',
    subtitle: 'Pick the job you came here to do — we will take care of the rest.',
    /** The card's own call to action. Here rather than in the JSX so the guard below sees it. */
    start: 'Start',
    cards: {
      PRODUCT_CATALOG: {
        title: 'Add products',
        body: 'Put all your products on Procurepaddy at once — one row per product.',
        footnote: 'Just the products. You record how many you have in the next step.',
      },
      STOCK_IN: {
        title: 'Record stock you received',
        body: 'Deliveries you bought outside Procurepaddy.',
        footnote: 'We pre-fill your products — you just add the quantities.',
      },
    },
    /** Under the stock card: the no-spreadsheet route for a small delivery (task 2.1). */
    quickEntry: 'Only a few items?',
    quickEntryLink: 'Record them here',
  },

  /*
   * "Record a delivery" (BULK_IMPORT_CX_PLAN.md task 2.1) — the same stock-in import, typed on a
   * phone instead of filled into a sheet. Worded for the storekeeper at the gate: what arrived,
   * from whom, for how much.
   */
  delivery: {
    title: 'Record a delivery',
    subtitle: 'Pick the supplier, then type how many of each arrived.',
    useSheet: 'Lots of lines? Use a spreadsheet instead',
    supplier: 'Supplier',
    supplierAny: 'Any supplier',
    date: 'Date it arrived',
    dateFuture: "The date can't be in the future.",
    dateMissing: 'Pick the date it arrived.',
    invoiceNo: 'Invoice or waybill number',
    invoiceHint: 'Optional',
    linesHeading: 'What arrived',
    search: 'Find a product',
    scanLabel: 'Scan a barcode',
    scanPlaceholder: 'Scan a barcode, or type it',
    scanAdded: (product: string) => `Added ${product}. Type how many came.`,
    scanFailed: 'We could not look that barcode up. Try again.',
    searchPlaceholder: 'Search by name or code',
    quantityLabel: (productName: string, comesIn: string) => `${productName}, ${comesIn} — how many arrived`,
    quantityInvalid: 'Type a number above 0.',
    priceLabel: (productName: string, comesIn: string) => `${productName}, ${comesIn} — price for one`,
    pricePlaceholder: 'Price for one (optional)',
    priceInvalid: 'Type a price of 0 or more, or leave it blank.',
    /** "₦42,000 a bag · same as last time" — the amount and unit words arrive already formatted. */
    priceSame: (amount: string, per: string) => `${amount} ${per} · same as last time`,
    priceLast: (amount: string, per: string) => `Last time: ${amount} ${per}`,
    priceChange: 'Change',
    priceChangeLabel: (productName: string, comesIn: string) => `Change the price for ${productName}, ${comesIn}`,
    somethingElse: '+ Something not on this list',
    notInCatalog: 'Not on the list at all?',
    notInCatalogLink: 'Add it on the products page first',
    noProductsTitle: 'No products yet',
    noProductsBody: 'Add your products first — then you can record what arrives.',
    noProductsAction: 'Go to products',
    supplierEmpty: (supplierName: string) => `${supplierName} has no products yet`,
    supplierEmptyAction: 'Show all products',
    /** Receiving a purchase order: its own lines first, then the rest of the catalog. */
    onOrder: (poNumber: string) => `Check against ${poNumber} — change any number that's different from what came`,
    anythingElse: 'Anything else that came',
    noMatch: (query: string) => `Nothing matches “${query}”.`,
    loadFailed: "We couldn't load your products.",
    hiddenTyped: (count: number) =>
      `${count} more ${count === 1 ? 'item you typed is' : 'items you typed are'} not shown in this list, and will be added too.`,
    showAll: 'Show them',
    submit: (count: number, total: string | null) =>
      `Add ${count} ${count === 1 ? 'item' : 'items'}${total ? ` · ${total}` : ''}`,
    submitEmpty: 'Type a quantity to add items',
    totalPartial: 'Total excludes lines without a price',
    /** Read out politely as the total changes; the visible button says the same. */
    totalAnnounce: (count: number, total: string | null) =>
      count === 0
        ? 'No items yet'
        : `${count} ${count === 1 ? 'item' : 'items'}${total ? `, ${total} in total` : ''}`,
    saving: 'Checking…',
    failed: "We couldn't record that delivery. Nothing was changed.",
    previewFailed: "We saved your lines but couldn't check them. Have a look here.",
    confirmTitle: 'Add this delivery?',
    confirmReassure: 'No stock has been recorded yet.',
    needsLook: (count: number) => `${count} ${count === 1 ? 'line needs' : 'lines need'} a look`,
    reviewFirst: 'Review first',
    notYet: 'Not yet',
    committing: 'Adding…',
    commitFailed: 'The delivery was not recorded. Nothing was changed.',
    done: 'Delivery recorded',
  },

  upload: {
    title: (kind: ImportKind) => KIND_COPY[kind].title,
    /**
     * Shown instead of the dropzone when the signed-in user is not allowed to run this kind of
     * import. The API would refuse them anyway (contract §3); being told why, here, beats a
     * server error after they have picked a file.
     */
    notAllowedTitle: (kind: ImportKind) =>
      kind === 'STOCK_IN'
        ? 'You cannot record stock for this company'
        : 'You cannot add or change products for this company',
    notAllowedBody:
      "Your account does not include it. Ask whoever manages your team's access if you need it.",
    dropzoneHeading: 'Drop your file here, or browse',
    dropzoneLimits: `Up to ${formatCount(MAX_ROWS)} rows · ${formatMegabytes(MAX_FILE_BYTES)} · .xlsx or .csv`,
    dropzoneActive: 'Release to use this file',
    /*
     * Two numbered steps, download then upload. The download used to be a small link under the
     * dropzone ("First time? Download the template"), which put it AFTER the thing it has to
     * come before — the people who needed it most were the ones who never scrolled to it. It is
     * also the only way a new company gets a sheet at all now that the inventory page no longer
     * carries a template button, so it has to be impossible to miss.
     */
    stepDownload: 'Step 1 — Get the sheet',
    stepUpload: 'Step 2 — Upload it',
    /**
     * Task 3.2. Offered beside the dropzone rather than on a page of its own: a person who has
     * the rows on their clipboard is already standing in front of the upload screen, and sending
     * them somewhere else to use them would be the third step this feature exists to remove.
     */
    pasteToggle: 'Or paste the rows instead',
    pasteHide: 'Use a file instead',
    pasteLabel: 'Paste your rows here',
    pasteHint: 'Straight off WhatsApp, or copied out of a spreadsheet. A heading row is welcome but not needed.',
    pastePlaceholder: 'Rice (Mama Gold)\t10\tbags\nOnion\t5\tbaskets',
    pasteSubmit: 'Check these rows',
    pasteChecking: 'Checking…',
    pasteFailed: 'We could not read those rows. Try pasting them again.',
    /*
     * "Template", not "product sheet". The stock sheet beside it arrives filled with the
     * company's own products; this one is blank apart from three example rows. Calling both a
     * "sheet" made the product one sound like a list of what you already have.
     */
    templateLink: 'Download blank template',
    templateBody:
      'One row per product: its name, what it comes in and what is inside one — and, if you like, how many you have now and what you paid. It opens with a short how-to and three examples to type over.',
    stockInTemplateLink: 'Download stock sheet',
    stockInTemplateBody:
      'Your products are already listed, one row for each way you buy them. Just type how many arrived.',
    alreadyHaveFile: 'Already filled one in? Skip to step 2.',
    /* BULK_IMPORT_CX_PLAN.md task 2.3 — how an existing product is changed in bulk. */
    editExistingPrompt: 'Changing products you already have?',
    editExistingLink: 'Download my products',
    editExistingRest: ', edit that sheet and upload it here. Rows you leave alone stay as they are.',
    /* BULK_IMPORT_CX_PLAN.md task 1.5 — which products the sheet lists, and the delivery asked once. */
    sheetScopeLabel: 'Which products should the sheet list?',
    sheetScopeAll: 'All my products',
    sheetScopeSupplier: "One supplier's products",
    sheetScopeLowStock: 'Only products running low',
    sheetScopeCategory: "One category's products",
    sheetScopeSelected: (count: number) =>
      `The ${count} product${count === 1 ? '' : 's'} you selected on the products page.`,
    sheetSupplierLabel: 'Supplier',
    sheetSupplierPlaceholder: 'Choose a supplier',
    sheetCategoryLabel: 'Category',
    sheetCategoryPlaceholder: 'Choose a category',
    sheetCategoryNone: 'You have no categories yet. You can add them from the products page.',
    stepDelivery: 'Step 2 — About this delivery',
    deliveryBody: 'Asked once for the whole sheet. A row that says something different keeps its own.',
    deliveryDate: 'Date it arrived',
    invoiceNo: 'Invoice or waybill number',
    invoiceHint: 'Optional — so you can find this delivery again.',
    deliverySupplier: 'Supplier',
    deliverySupplierAny: 'As written on each row',
    deliverySupplierHint: 'Used for rows that leave the supplier blank.',
    stockInStepUpload: 'Step 3 — Upload it',
    submit: 'Upload and check it',
    checking: 'Checking your file…',
    /** Drawn *and* written: a bar on its own tells nobody how much longer to wait. */
    sending: (percent: number) => (percent >= 100 ? 'Sent — checking it now' : `Sending… ${percent}%`),
    clear: 'Choose a different file',
    tooLarge: (bytes: number) =>
      `That file is ${formatMegabytes(bytes)} — the limit is ${formatMegabytes(MAX_FILE_BYTES)}. Try saving it as .xlsx, or split it in two.`,
    wrongType: (name: string) =>
      `We can read .xlsx and .csv files. "${name}" is neither — open it in Excel and save it as .xlsx.`,
    empty: 'That file has no rows in it.',
  },

  recent: {
    title: 'Recent imports',
    empty: 'Nothing imported yet',
    emptyBody: 'Once you upload a file it shows up here, so you can pick it back up or undo it.',
    resume: 'Pick up where you left off',
    view: 'View',
    undo: 'Undo',
    inProgress: 'Not finished',
    expired: 'Expired',
    // FAILED never means "we could not read this file" — an unreadable file is refused at upload
    // with a 400 and never becomes an import at all. FAILED is set only when a commit that had
    // already validated clean blew up part-way and rolled back, so the badge has to say that.
    failed: "Didn't go through",
  },

  review: {
    title: (filename: string) => `Review · ${filename}`,
    /**
     * The 48-hour retention line. Spec §9.6 says mention it exactly once, plainly, and this is
     * the one place — it belongs next to "Save & finish later", because that is the moment the
     * question "how long do I have?" is actually being asked.
     */
    retention: `We'll keep this for ${Math.round(SESSION_TTL_HOURS / 24)} days, so you can come back to it.`,
    ready: (count: number) => `${formatCount(count)} ready`,
    needAttention: (count: number) => `${formatCount(count)} need attention`,
    toCheck: (count: number) => `${formatCount(count)} to check`,
    skipped: (count: number) => `${formatCount(count)} skipped`,
    /**
     * What a screen reader hears when the counters change.
     *
     * The visible counters drop a whole `<span>` out of the DOM when a count reaches zero, and a
     * node *removed* from a live region is not announced by any major screen reader — so fixing
     * the last bad row, the moment this screen exists for, would be completely silent. One
     * sentence that is always present and only ever changes its text is announced every time.
     */
    liveSummary: (ready: number, errors: number, warnings: number) => {
      const parts = [`${formatCount(ready)} ready`]
      if (errors > 0) parts.push(`${formatCount(errors)} need attention`)
      if (warnings > 0) parts.push(`${formatCount(warnings)} to check`)
      return errors === 0 && warnings === 0
        ? `${parts.join(', ')}. Nothing left to fix.`
        : `${parts.join(', ')}.`
    },
    /** The badge on a phone's issue card — a per-row count, not the file-wide one. */
    cardIssues: (count: number) =>
      count === 1 ? '1 thing to fix' : `${formatCount(count)} things to fix`,
    cardChecks: (count: number) =>
      count === 1 ? '1 thing to check' : `${formatCount(count)} things to check`,
    filterAll: 'All',
    filterIssues: 'Issues',
    filterLabel: 'Which rows to show',
    allGood: (count: number) => `All ${pluralRows(count)} look good.`,
    allGoodBody: "Nothing to fix — we checked every row against your catalog, your suppliers and your units.",
    allGoodSkipped: (count: number) =>
      count === 1 ? "1 row was blank, so we'll leave it out." : `${pluralRows(count)} were blank, so we'll leave them out.`,
    seeRows: (count: number) => (count === 1 ? 'See the row' : `See all ${formatCount(count)} rows`),
    hideRows: 'Hide the rows',
    cleanRowsHint: 'Spot something wrong? Click any cell to change it before you continue.',
    saveForLater: 'Save & finish later',
    savedToast: 'Saved. Pick it back up any time from Recent imports.',
    continue: 'Continue',
    continueBlocked: (count: number) =>
      `Fix the ${pluralRows(count)} above and you can carry on.`,
    discard: 'Discard this upload',
    discardTitle: 'Discard this upload?',
    discardBody: 'Nothing has been imported yet, so nothing will change in your catalog. The file itself is untouched.',
    discardConfirm: 'Discard it',
    discardedToast: 'Upload discarded. Nothing was changed.',
    showAllColumns: 'Show every column',
    showFewerColumns: 'Show only what matters',
    columnsNote: (shown: number, total: number) =>
      `Showing ${shown} of ${total} columns — the ones you need to act on.`,
    rowLabel: (excelRow: number) => `Row ${excelRow}`,
    continuation: '(same SKU)',
    continuationExplainer: (parentRow: number) =>
      `Another supplier for the product on row ${parentRow}. Only the supplier columns count on this line.`,
    editCell: (label: string, excelRow: number) => `Edit ${label} on row ${excelRow}`,
    commitEdit: 'Press Enter to save, Escape to cancel',
    saveCell: 'Save',
    cancelCell: 'Cancel',
    skipRow: 'Leave this row out',
    unskipRow: 'Put this row back in',
    skippedBadge: 'Left out',
    okBadge: 'Ready',
    bulkFix: (count: number, value: string) =>
      `Fix all ${formatCount(count)} "${value}" rows`,
    /**
     * The same affordance for a value not worth quoting.
     *
     * `UNIT_UX_CONTRACT.md` §5.1's warning — *"20 kg — did you mean 20 bags (1,000 kg)?"* — is
     * grouped on a bare number, and `Fix all 12 "20" rows` reads like a rendering bug. Contract
     * §8.3 requires the count and nothing more; quoting the value is a bonus that only pays when
     * the value is recognisable, which is what makes "KGS" worth quoting and "20" not.
     */
    bulkFixRows: (count: number) => `Fix all ${formatCount(count)} rows`,
    bulkFixDone: (count: number) => `Fixed ${pluralRows(count)}.`,
    bulkFixNeedsValue: 'Pick a replacement first',
    /**
     * The hover/announced form of the `"= 2,000 kg"` line under a quantity cell.
     *
     * The visible string is server-composed and stays exactly as sent (`UNIT_UX_CONTRACT.md`
     * §6.2). This wraps it in the sentence that says what it *means*, because "= 2,000 kg" alone
     * is a fragment and a fragment is not enough for someone hearing the cell read out. The verb
     * is future tense on purpose: nothing has been recorded yet, and the whole point of the
     * review step is that it is the last moment before anything is.
     */
    baseQuantityTitle: (text: string) => `Your stock will go up by ${text.replace(/^=\s*/, '')}.`,
    /**
     * The announced form of the per-pack cost echo under a cost cell — `UNIT_UX_CONTRACT.md` §9.2.
     *
     * §9.2 anchors every stored cost to the STOCK unit (₦ per ml, never per keg) because that is
     * the only figure comparable across suppliers whose packs differ — and it names the price of
     * that choice in the same breath: an invoice reading "₦80,000 a bag" has to be divided by 80
     * before it is typed. The echo is how that is paid down, so a misplaced factor of eighty is
     * visible in the same glance as the number that caused it, rather than three screens later as
     * a margin nobody can explain.
     *
     * The visible string comes from `features/products/unitCopy.formatPackCostEcho` and is
     * rendered exactly as that returns it. This only wraps it in a sentence, for the same reason
     * {@link baseQuantityTitle} does: "= ₦80,000.00 / bag" read out on its own, with no column
     * header attached to it, is a fragment nobody can place.
     */
    packCostTitle: (text: string) => `That works out at ${text.replace(/^=\s*/, '')}.`,
    /**
     * The click/tap/keyboard-focus toggle beside the quantity and cost echoes — never hover.
     * Hover is not reachable on touch, and a hover popover inside this grid's horizontal scroll
     * tends to cover the very cell it explains. `aria-expanded` on the button already tells a
     * screen reader whether it is open; the label changes too, since a sighted reader scanning
     * the grid should not have to check an icon's rotation to know which state they're looking
     * at.
     */
    calculationToggle: (open: boolean) => (open ? 'Hide the working' : 'Show the working'),
    editFailed: "That change didn't save. We've put the old value back.",
    stockInLink: 'Record stock you received',
    /** Every row fixed while the reader was on the page: the rows stay, and Continue is theirs to press (owner, 2026-12-21). */
    allFixed: 'All fixed. Check the rows, then press Continue.',
    noIssues: 'Nothing needs attention',
    noIssuesBody: 'Every row in this file is ready to import.',
    noRows: 'No rows to show',
    loadFailed: "We couldn't load this upload.",
    expiredTitle: 'This upload has expired',
    expiredBody: `We keep an unfinished upload for ${Math.round(SESSION_TTL_HOURS / 24)} days. Upload the file again and we'll pick it up from there.`,
    /**
     * FAILED is a commit that blew up, not a file we could not open.
     *
     * A file we cannot read is refused at upload with a 400 and never gets this far — there is no
     * import to come back to and no URL to land on. The only way to reach FAILED is for a file
     * that had already validated clean to fail part-way through the write and roll back, which is
     * exactly why the previous wording was harmful: it sent someone whose file was fine off to
     * re-save it in Excel, and said nothing about the thing they actually need to know, which is
     * that their catalog and their stock are untouched.
     *
     * Phrased to match the sentence the server sends on the same failure, so the toast and the
     * screen do not tell the same story two ways.
     */
    failedTitle: 'This import could not be completed',
    failedBody:
      'Something went wrong part-way through, so nothing was imported and nothing in your catalog or your stock was changed. Upload the file again to try once more.',
    parsing: 'Reading your file…',
    parsingBody: 'This usually takes a few seconds.',

    /**
     * Shown when an in-progress review was parsed against the old column names.
     *
     * `UNIT_UX_CONTRACT.md` §5.2 renamed three stock-in columns and §5.1 renamed one on the
     * catalog sheet. Every old spelling stays a permanent read alias, so a saved template still
     * uploads correctly — but an upload that was already sitting in review when the change went
     * out holds the old keys in its stored rows, and the grid asks for the new ones and gets
     * nothing back. Every cell reads "—".
     *
     * It clears itself: an unfinished upload is kept for two days and then expires. What it must
     * not do is clear itself quietly. A grid of empty cells under a live Continue button is an
     * invitation to import a file nobody can see any more, which is a worse failure than the
     * blank cells themselves — so this says what happened, says nothing was changed, and names
     * the one action that fixes it.
     */
    staleTitle: 'This upload was checked against our older column names',
    staleBody:
      "We've since renamed a few columns, so the rows below can't be shown properly. Nothing has been imported and nothing in your catalog has changed. Upload the same file again and it will read correctly — your saved template still works, the old column names are still accepted.",
    staleAction: 'Upload it again',

    /**
     * The grid's own furniture. It used to be inline in `ReviewGrid`, which put the copy most
     * likely to be tweaked in a hurry outside the reach of `assertCopyIsClean()` below.
     */
    gridCaption:
      'Rows from your file. Each cell can be edited — press Enter to open a cell, Escape to leave it.',
    gridRegion: 'Your rows — scroll sideways for the rest of the columns',
    colRow: 'Row',
    colStatus: 'Status',
    statusValid: 'Ready',
    statusCommitted: 'Imported',
    statusError: 'Needs attention',
    statusWarning: 'Worth a look',
    statusSkipped: 'Left out',
  },

  resolve: {
    vendorHeading: (rows: number) =>
      `${pluralRows(rows)} ${rowsVerb(rows, 'names', 'name')} a supplier we don't recognise`,
    unitHeading: (rows: number) =>
      `${pluralRows(rows)} ${rowsVerb(rows, 'uses', 'use')} a unit we don't recognise`,
    productHeading: (rows: number) =>
      `${pluralRows(rows)} ${rowsVerb(rows, 'names', 'name')} a product you don't stock yet`,
    usedOn: (rows: number) => `used on ${pluralRows(rows)}`,
    choose: 'Choose…',
    chooseLabel: (value: string) => `What "${value}" should be`,
    // No leading "+" — the button draws its own plus icon, and two of them read as a typo.
    createNew: 'Create new',
    createNewVendor: 'Add as a new supplier',
    createNewProduct: 'Create this product',
    /**
     * `UNIT_UX_CONTRACT.md` §1: `Product.unitOfMeasure` is called the **Stock unit**, and
     * "measured in" is one of the spellings the table bans by name — it was the product form's
     * word, "(base unit)" was the stock-in modal's, and this screen's was a third. The name comes
     * from `UNIT_COPY` so there is one place to change it and one thing to grep for.
     *
     * Not phrased as "What is X counted in?" even though that reads more naturally: "Counted in"
     * is the locked name for a *different* concept (which unit a typed number is in), and reusing
     * it here would rebuild the exact collision §1 exists to prevent.
     */
    baseUnitLabel: (name: string) => `${UNIT_COPY.STOCK_UNIT} for ${name}`,
    baseUnitHint:
      'Everything we store for it is counted this way. We need it before we can record a delivery.',
    baseUnitMissing: `Pick its ${UNIT_COPY.STOCK_UNIT.toLowerCase()} first`,
    leaveBlank: 'Leave blank',
    skipRows: (rows: number) =>
      rows === 1 ? 'Leave that row out' : `Leave those ${pluralRows(rows)} out`,
    apply: (rows: number) => `Apply to ${pluralRows(rows)}`,
    applyAll: (choices: number) => `Apply all ${formatCount(choices)} choices`,
    applyingProgress: (done: number, total: number) =>
      `Applying… ${formatCount(done)} of ${formatCount(total)}`,
    /**
     * Only the cards on screen are counted by "Apply all", so this says how many are not — a
     * button that silently accepted 380 unseen fuzzy matches would be the opposite of the
     * "one decision, forty-seven rows" idea it is meant to serve.
     */
    showMore: (hidden: number) =>
      hidden === 1 ? 'Show 1 more' : `Show the other ${formatCount(hidden)}`,
    showFewer: 'Show fewer',
    hiddenNote: (hidden: number) =>
      `${formatCount(hidden)} more are hidden for now. "Apply all" only covers the ones on screen.`,
    resolved: 'Sorted',
    resolvedAs: (label: string) => `Using ${label}`,
    applyFailed: "That didn't stick. Nothing was changed — try again.",
    /** The one-line promise under each group heading. Lives here so the guard below sees it. */
    onceForAll: 'Answer once and we will apply it to every row that used it.',
    appliedToast: (rows: number) => `${pluralRows(rows)} updated.`,
    matchHint: (hint: string | null) => hint ?? '',
  },

  mapping: {
    title: 'Which column is which?',
    body: "This file doesn't use our template, so tell us what each column holds. We've guessed where we could.",
    ignore: "Don't import this column",
    missing: (labels: string) => `We still need a column for ${labels}.`,
    save: 'Use these columns',
    saving: 'Rechecking every row…',
    /**
     * Two of the file's columns pointed at the same field. Left unsaid, one of them silently
     * wins on the server and the user never learns which — so it blocks, and names the field.
     */
    duplicate: (labels: string) =>
      `More than one of your columns is set to ${labels}. Pick one for each, and set the others to "Don't import this column".`,
    unmapped: 'Not matched',
    yourColumn: 'Your column',
    ourField: 'What it holds',
    saveFailed: "We couldn't apply that. Nothing changed.",
  },

  confirm: {
    back: 'Back',
    blockedTitle: 'Not ready yet',
    loadFailed: "We couldn't work out what this import would do.",
    working: 'Importing…',
    failed: 'The import did not run. Nothing was changed.',
    reassure: 'Nothing has changed in your catalog yet.',
    reassureStockIn: 'No stock has been recorded yet.',
  },

  result: {
    viewProducts: 'View products',
    /*
     * §16's handoff. The product sheet no longer asks how much you have, so the moment it
     * finishes is the moment to ask — and the stock sheet arrives with these products already
     * listed, so the next step is typing numbers rather than building another sheet.
     */
    nextStockTitle: 'Next: add how much you have',
    nextStockBody: 'Your stock sheet comes with these products already listed — just type the quantities.',
    nextStockAction: 'Record your stock',
    viewStock: 'View products',
    downloadReport: 'Download report',
    reportHint: 'A spreadsheet of every row and what happened to it.',
    undo: 'Undo this import',
    undoTitle: 'Undo this import?',
    undoBody:
      'We will put everything back the way it was before this file ran. Anything you have changed by hand since then stays as it is.',
    undoConfirm: 'Yes, undo it',
    undoneToast: 'Undone. Everything is back the way it was.',
    undoFailed: "We couldn't undo that. Nothing was changed.",
    undoBlockedTitle: "This one can't be undone",
    undoBlockedRow: (excelRow: number) => `Row ${excelRow}`,
    importAnother: 'Import another file',
    notUndoable: 'This import can no longer be undone.',
  },

  steps: {
    progressLabel: 'Import progress',
    upload: 'Upload',
    review: 'Review',
    confirm: 'Confirm',
  },

  common: {
    retry: 'Try again',
    back: 'Back',
    loading: 'Loading',
  },
} as const

/**
 * Development-time guard for spec §9.6 / contract §8.6: the four words must appear nowhere in
 * the UI. Copy lives here, so checking here catches it. Functions are called with plausible
 * arguments so their output is checked too, not just the literals.
 *
 * The list also carries `UNIT_UX_CONTRACT.md` §1's banned spellings, which is what §7.5 means by
 * "one name per concept, everywhere". `UNIT_UX_REMEDIATION_PLAN.md` §2 traced how the four
 * vocabularies grew, and none of them was anybody's mistake — each author picked a reasonable
 * word for a concept that had no agreed one. A grep that fires the moment a fifth reasonable word
 * is typed is the cheapest thing that stops it happening a fifth time.
 *
 * "vendor" is here rather than "Vendor": the code name stays `vendor_name` on the wire and in
 * `UnresolvedValueKind`, and neither of those is copy. Only strings in this module are checked,
 * so a wire key can keep its name while the sentence about it says Supplier.
 */
const BANNED = [
  'escrow',
  'session',
  'staging',
  'batch',
  // UNIT_UX_CONTRACT.md §1, in table order.
  'measured in',
  'base unit',
  'unit of measure',
  'uom',
  'packaged as',
  'delivered as',
  'packaging',
  'pack size',
  'unit of entry',
  'vendor',
  'their sku',
  'qty on hand',
  /*
   * §9.4's renames, added with the pack-anchored quantity model.
   *
   * `unit_of_measure`→`stock_unit`, `packaging_unit`→`pack`, `packaging_size`→`units_per_pack`,
   * `low_stock_threshold`→`low_stock_alert_at`, and `opening_stock_counted_in` deleted outright.
   * Every old spelling survives as a header read alias so a downloaded sheet still maps — but an
   * alias is a parsing rule, not a name, and none of these may ever be said to a user again.
   *
   * They are listed because both spellings now exist in the codebase at once, which is precisely
   * the condition under which the wrong one gets typed into a tooltip by somebody who saw it in a
   * migration comment ten minutes earlier. `UNIT_UX_REMEDIATION_PLAN.md` §2 is the record of how
   * four vocabularies grew this way, none of them anybody's mistake.
   */
  'quantity on hand',
  'low stock threshold',
  'counted in for opening stock',
  'opening stock counted in',
  /*
   * `PACK_ENTRY_REDESIGN.md` §3 locks **Size** for `Product.size` and bans the words that make it
   * sound like a unit. Only "unit size" is listed: "volume", "weight" and "capacity" are banned as
   * NAMES for that field but are ordinary English elsewhere in this module, and a substring lint
   * cannot tell the two uses apart. "Unit size" has no other legitimate use here.
   */
  'unit size',
] as const

function walk(value: unknown, path: string, report: (where: string, text: string) => void): void {
  if (typeof value === 'string') {
    const lower = value.toLowerCase()
    const hit = BANNED.find((word) => lower.includes(word))
    if (hit) report(path, value)
    return
  }
  if (typeof value === 'function') {
    try {
      walk((value as (...args: unknown[]) => unknown)(3, 'Kilogram (kg)'), path, report)
    } catch {
      /* a function with a different arity — its literals are checked by its neighbours */
    }
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, `${path}[${index}]`, report))
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) walk(child, `${path}.${key}`, report)
  }
}

/**
 * The same check, for a copy module that lives in another feature.
 *
 * Exported rather than copied because the banned list above is the point: a second hand-kept
 * copy of it in `features/expected/copy.ts` would drift the first time a word is added here, and
 * a lint that only covers half the sentences a user reads is not a lint.
 */
export function bannedWordProblems(value: unknown, label: string): string[] {
  const problems: string[] = []
  walk(value, label, (where, text) => problems.push(`${where}: ${text}`))
  return problems
}

export function assertCopyIsClean(): string[] {
  return [...bannedWordProblems(copy, 'copy'), ...bannedWordProblems(KIND_COPY, 'KIND_COPY')]
}

if (import.meta.env.DEV) {
  const problems = assertCopyIsClean()
  if (problems.length > 0) {
    // eslint-disable-next-line no-console
    console.error('[imports/copy] banned words reached user-facing copy:\n' + problems.join('\n'))
  }
}
