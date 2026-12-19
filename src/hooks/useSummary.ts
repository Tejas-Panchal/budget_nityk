import { useQuery } from "@tanstack/react-query";
import { getSummary } from "../lib/api";

export function useSummary(month: string) {
  return useQuery({
    queryKey: ["summary", month],
    queryFn: () => getSummary(month),
  });
}
