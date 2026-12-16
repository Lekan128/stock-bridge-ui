import { SearchablePicker } from '@/components/SearchablePicker'
import { companyCategoriesApi } from '@/features/products/categories/api'
import { CATEGORY_NAME_MAX_LENGTH, type CompanyCategory } from '@/features/products/categories/types'

export interface CategoryFieldProps {
  /** A category id, or '' for none. */
  value: string
  onChange: (categoryId: string) => void
  categories: CompanyCategory[]
  loading: boolean
  /** Why the list did not load, if it did not. The field still works as "No category". */
  loadError: string | null
  /** MANAGE_PRODUCTS — whether "+ New category" is offered at all. */
  canCreate: boolean
  /** Called with the category the server just created, before it is selected. */
  onCreated: (category: CompanyCategory) => void
  error?: string
}

/**
 * The product form's optional "Category": the searchable picker (GADGET_SELLERS_PLAN.md §4), with "+ New category"
 * in place. Search appears past seven categories and ignores capitals, spaces and dashes, and a new one with the
 * same name as one already there is offered as "Use it?" instead of being made twice.
 */
export function CategoryField({ value, onChange, categories, loading, loadError, canCreate, onCreated, error }: CategoryFieldProps) {
  return (
    <SearchablePicker
      id="categoryId"
      label="Category"
      value={value}
      onChange={onChange}
      options={categories.map((category) => ({
        id: category.id,
        name: category.name,
        detail: category.productCount ? String(category.productCount) : undefined,
      }))}
      noneLabel="No category"
      noun="category"
      nounPlural="categories"
      loading={loading}
      canCreate={canCreate}
      onCreate={async (name) => {
        // 409 (the name exists) and 400 (blank, too long) both carry a sentence for the user; the picker shows it.
        const created = await companyCategoriesApi.create({ name })
        onCreated(created)
        return { id: created.id, name: created.name }
      }}
      newPlaceholder="Drinks"
      maxNameLength={CATEGORY_NAME_MAX_LENGTH}
      error={error}
      hint={
        loading
          ? 'Loading your categories…'
          : loadError
            ? `${loadError} You can still save this product without one.`
            : 'Group your products your own way, so you can find them and list them on a stock sheet together.'
      }
    />
  )
}
