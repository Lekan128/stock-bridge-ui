import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/Button'
import { Sheet } from '@/components/Sheet'
import { TextField } from '@/components/TextField'
import { isAppError } from '@/types/api'
import { branchesApi } from '@/features/branches/branchesApi'
import { BranchProductPicker, addProductsToBranch } from '@/features/branches/BranchProductPicker'
import { BRANCHES_KEY } from '@/features/branches/BranchProvider'
import { useWorkingBranch } from '@/features/branches/useWorkingBranch'
import { PERMISSIONS } from '@/auth/permissions'
import { useAuth } from '@/auth/useAuth'
import { useUsers } from '@/features/users/hooks/useUsers'
import { usersApi } from '@/features/users/api/usersApi'
import type { Branch } from '@/features/branches/types'

type Step = 'existing' | 'name' | 'products' | 'choose' | 'stock' | 'people' | 'done'

/**
 * Adding a branch (MULTI_BRANCH_UX_PLAN.md §5.1), one question a step. The second branch also renames the
 * one the company already has - "Head Office" is wrong for most, and it will be on every waybill - and
 * switches the company to counting per branch (the server copies every figure to the main branch in the
 * same step). Stock gets to the new branch by sending it from the one that has it, counting it, or a
 * stock sheet.
 *
 * A task, so a `Sheet` (DESIGN.md), not a screen in place of the Branches page: the list stays beside it
 * on a laptop and shows the new branch as soon as it is added. Each step's buttons are the sheet's footer.
 */
export function AddBranchFlow({ onDone }: { onDone: () => void }) {
  const { branches, isMultiBranch, working } = useWorkingBranch()
  const { user } = useAuth()
  const canSend = user?.type === 'tenant' && user.permissions.includes(PERMISSIONS.SEND_STOCK)
  const queryClient = useQueryClient()
  const current = branches.find((branch) => branch.main) ?? branches[0]
  const [step, setStep] = useState<Step>(isMultiBranch ? 'name' : 'existing')
  const [existingName, setExistingName] = useState(current?.name ?? '')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [moreDetails, setMoreDetails] = useState(false)
  const [created, setCreated] = useState<Branch | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // "Which products will Ikeja have?" (owner, 2026-11-17): all of them unless chosen; none adds stock.
  const [productsChoice, setProductsChoice] = useState<'all' | 'choose' | 'later'>('all')
  const [chosenProducts, setChosenProducts] = useState<string[]>([])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setProblem(null)
    try {
      await action()
    } catch (error) {
      setProblem(isAppError(error) ? error.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const refresh = () => queryClient.invalidateQueries({ queryKey: BRANCHES_KEY })

  const cancel = (
    <Button type="button" variant="secondary" onClick={onDone}>
      Cancel
    </Button>
  )
  const footer =
    step === 'existing' ? (
      <>
        {cancel}
        <Button type="submit" form="add-branch-existing" variant="action" loading={busy} disabled={!existingName.trim()}>
          Next
        </Button>
      </>
    ) : step === 'name' ? (
      <>
        {cancel}
        <Button type="submit" form="add-branch-name" variant="action" loading={busy} disabled={!name.trim()}>
          Add branch
        </Button>
      </>
    ) : step === 'products' ? (
      <Button
        variant="action"
        loading={busy}
        onClick={() => {
          if (productsChoice === 'choose') return setStep('choose')
          if (productsChoice === 'later' || !created) return setStep('stock')
          void run(async () => {
            await addProductsToBranch(created.id, { all: true })
            setStep('stock')
          })
        }}
      >
        Next
      </Button>
    ) : step === 'choose' ? (
      <>
        <Button variant="secondary" onClick={() => setStep('products')}>
          Back
        </Button>
        <Button
          variant="action"
          loading={busy}
          disabled={chosenProducts.length === 0}
          onClick={() =>
            created &&
            void run(async () => {
              await addProductsToBranch(created.id, { all: false, ids: chosenProducts })
              setStep('stock')
            })
          }
        >
          {chosenProducts.length === 0 ? 'Add products' : `Add ${chosenProducts.length} ${chosenProducts.length === 1 ? 'product' : 'products'}`}
        </Button>
      </>
    ) : step === 'stock' ? (
      <Button onClick={() => setStep('people')}>Later</Button>
    ) : step === 'people' ? (
      <>
        <Button variant="secondary" onClick={() => setStep('done')}>
          Skip
        </Button>
        <Button type="submit" form="add-branch-people" variant="action" loading={busy}>
          Save
        </Button>
      </>
    ) : (
      <Button variant="action" onClick={onDone}>
        Done
      </Button>
    )

  return (
    <Sheet open onClose={onDone} title="Add a branch" size={step === 'choose' ? 'lg' : 'md'} footer={footer}>
      {step === 'existing' && current && (
        <form
          id="add-branch-existing"
          onSubmit={(event) => {
            event.preventDefault()
            void run(async () => {
              if (existingName.trim() && existingName.trim() !== current.name) {
                await branchesApi.update(current.id, { name: existingName.trim() })
              }
              setStep('name')
            })
          }}
          className="flex flex-col gap-4"
        >
          <h3 className="text-base font-semibold text-neutral-900">First, what do you call the place you already have?</h3>
          <TextField
            id="existing-branch-name"
            label="Branch name (current branch)"
            value={existingName}
            autoFocus
            onFocus={(event) => event.target.select()}
            onChange={(event) => setExistingName(event.target.value)}
            hint="All your current stock, history and staff stay here."
          />
        </form>
      )}

      {step === 'name' && (
        <form
          id="add-branch-name"
          onSubmit={(event) => {
            event.preventDefault()
            void run(async () => {
              const branch = await branchesApi.add({
                name: name.trim(),
                phone: phone.trim() || undefined,
                address: address.trim() || undefined,
              })
              setCreated(branch)
              await refresh()
              setStep('products')
            })
          }}
          className="flex flex-col gap-4"
        >
          <h3 className="text-base font-semibold text-neutral-900">What's the new branch called?</h3>
          <TextField id="new-branch-name" label="New branch name" value={name} autoFocus onChange={(event) => setName(event.target.value)} />
          {/* Folded away: the name is the one question here (§5.1 step 2). */}
          {moreDetails ? (
            <>
              <TextField id="new-branch-address" label="Address (optional)" value={address} onChange={(event) => setAddress(event.target.value)} />
              <TextField id="new-branch-phone" label="Phone (optional)" value={phone} onChange={(event) => setPhone(event.target.value)} />
            </>
          ) : (
            <button
              type="button"
              onClick={() => setMoreDetails(true)}
              className="inline-flex min-h-11 items-center self-start text-sm font-medium text-primary-700 hover:underline"
            >
              Add address and phone
            </button>
          )}
        </form>
      )}

      {step === 'products' && created && (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-base font-semibold text-neutral-900">Which products will {created.name} have?</legend>
          <p className="text-sm text-neutral-600">
            {created.name} starts with no stock. The products you add show there at 0 until stock arrives.
          </p>
          {(
            [
              ['all', 'All products', `Every product you have now. You can take any off later, on the product.`],
              ['choose', 'Choose products', 'Tick the ones it will have.'],
              ['later', 'Choose later', `From ${created.name}'s row in Branches, or its Inventory.`],
            ] as const
          ).map(([value, label, hint]) => (
            <label
              key={value}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 text-sm ${
                productsChoice === value ? 'border-primary-500 bg-primary-50' : 'border-neutral-200'
              }`}
            >
              <input
                type="radio"
                name="branch-products"
                className="mt-0.5"
                checked={productsChoice === value}
                onChange={() => setProductsChoice(value)}
              />
              <span>
                <span className="font-medium text-neutral-900">{label}</span>
                <span className="block text-neutral-600">{hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {step === 'choose' && created && (
        <BranchProductPicker
          branchId={created.id}
          branchName={created.name}
          selected={chosenProducts}
          onSelectedChange={setChosenProducts}
          onAddAll={() =>
            void run(async () => {
              await addProductsToBranch(created.id, { all: true })
              setStep('stock')
            })
          }
        />
      )}

      {step === 'stock' && created && (
        <div className="flex flex-col gap-4">
          <h3 className="text-base font-semibold text-neutral-900">How will stock get to {created.name}?</h3>
          <p className="text-sm text-neutral-600">{created.name} starts empty.</p>
          <div className="flex flex-col gap-2">
            {canSend && (
              <Link
                to={`/app/transfers/send?to=${created.id}${(working ?? current) ? `&from=${(working ?? current)!.id}` : ''}`}
                className="rounded-lg border border-neutral-200 px-4 py-3 text-sm hover:bg-neutral-50"
              >
                <span className="font-medium text-neutral-900">Send stock from {(working ?? current)?.name ?? 'another branch'}</span>
                <span className="block text-neutral-600">A waybill to {created.name}: they receive it when it arrives.</span>
              </Link>
            )}
            <Link to="/app/products" className="rounded-lg border border-neutral-200 px-4 py-3 text-sm hover:bg-neutral-50">
              <span className="font-medium text-neutral-900">Count what's already there</span>
              <span className="block text-neutral-600">Open Inventory at {created.name} and count each product.</span>
            </Link>
            <Link to="/app/products/import/new" className="rounded-lg border border-neutral-200 px-4 py-3 text-sm hover:bg-neutral-50">
              <span className="font-medium text-neutral-900">Upload a stock sheet</span>
              <span className="block text-neutral-600">The usual stock sheet, recorded at the branch you choose.</span>
            </Link>
          </div>
        </div>
      )}

      {step === 'people' && created && <PeopleStep branch={created} run={run} onDone={() => setStep('done')} />}

      {step === 'done' && created && (
        <div className="flex flex-col gap-4">
          <h3 className="text-base font-semibold text-neutral-900">{created.name} is ready.</h3>
          <p className="text-sm text-neutral-600">Everyone on this account now sees a branch name at the top of the screen.</p>
        </div>
      )}

      {problem && (
        <p role="alert" className="mt-4 text-sm text-danger-700">
          {problem}
        </p>
      )}
    </Sheet>
  )
}

/** "Who works there?" (§5.1 step 4): the company's people, ticked to add this branch to theirs. */
function PeopleStep({
  branch,
  run,
  onDone,
}: {
  branch: Branch
  /** The flow's own: the footer's Save shows it working, and a refusal shows under the step. */
  run: (action: () => Promise<void>) => Promise<void>
  onDone: () => void
}) {
  const { data } = useUsers({ page: 0, size: 100 })
  const [ticked, setTicked] = useState<string[]>([])
  const people = data?.content.filter((person) => person.active) ?? []

  return (
    <form
      id="add-branch-people"
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void run(async () => {
          for (const person of people.filter((candidate) => ticked.includes(candidate.id))) {
            await usersApi.update(person.id, { branchIds: [...new Set([...(person.branchIds ?? []), branch.id])] })
          }
          onDone()
        })
      }}
    >
      <h3 className="text-base font-semibold text-neutral-900">Who works at {branch.name}?</h3>
      <ul className="flex flex-col gap-2">
        {people.map((person) => (
          <li key={person.id}>
            {person.worksEverywhere ? (
              <p className="text-sm text-neutral-600">
                {displayName(person)} - works at every branch, from their role
              </p>
            ) : (
              <label className="flex items-center gap-2 text-sm text-neutral-800">
                <input
                  type="checkbox"
                  checked={ticked.includes(person.id)}
                  onChange={() =>
                    setTicked((list) => (list.includes(person.id) ? list.filter((id) => id !== person.id) : [...list, person.id]))
                  }
                />
                {displayName(person)}
              </label>
            )}
          </li>
        ))}
      </ul>
      <p className="text-sm text-neutral-600">
        Adding someone new? <Link to="/app/users" className="font-medium text-primary-700 hover:underline">Invite them from Users</Link>{' '}
        and choose {branch.name} there.
      </p>
    </form>
  )
}

function displayName(person: { firstName?: string | null; lastName?: string | null; username: string }) {
  const name = [person.firstName, person.lastName].filter(Boolean).join(' ').trim()
  return name || person.username
}
