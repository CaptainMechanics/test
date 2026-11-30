import SearchForm from '@/components/SearchForm';
import type { SearchFormProps } from '@/components/SearchForm';

/** 展开式查询表单；字段和状态逻辑与 SearchForm 共用。 */
export default function ExpandedSearch(props: SearchFormProps) {
  return (
    <SearchForm
      {...props}
      expandable={props.expandable ?? props.isExpanded ?? true}
      defaultExpanded={props.defaultExpanded ?? props.isExpand ?? false}
    />
  );
}

export type { SearchFormProps as ExpandedSearchProps } from '@/components/SearchForm';
