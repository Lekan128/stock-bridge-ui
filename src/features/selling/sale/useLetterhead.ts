import { useApiQuery } from '@/data/useApiQuery'
import { companyApi } from '@/features/company/api/companyApi'

/** The logo and phone at the top of a full-page receipt. Kept on the device, so it prints offline too. */
export function useLetterhead(enabled: boolean) {
  return useApiQuery({
    queryKey: ['company', 'letterhead'],
    queryFn: companyApi.get,
    fallbackError: "Couldn't load your logo.",
    enabled,
    staleTime: 10 * 60_000,
  })
}
