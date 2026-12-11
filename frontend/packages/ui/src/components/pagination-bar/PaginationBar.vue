<script setup lang="ts">
import Pagination from "../../ui/pagination/Pagination.vue";
import PaginationContent from "../../ui/pagination/PaginationContent.vue";
import PaginationEllipsis from "../../ui/pagination/PaginationEllipsis.vue";
import PaginationItem from "../../ui/pagination/PaginationItem.vue";
import PaginationNext from "../../ui/pagination/PaginationNext.vue";
import PaginationPrevious from "../../ui/pagination/PaginationPrevious.vue";

/**
 * Attribute-driven pagination composed from the Pagination primitives:
 * bind `v-model:page` and pass `total` (item count); page numbers and
 * ellipses are derived by reka.
 */
withDefaults(
  defineProps<{
    total: number;
    itemsPerPage?: number;
    siblingCount?: number;
    ariaLabel?: string;
  }>(),
  { itemsPerPage: 10, siblingCount: 1, ariaLabel: "分页" },
);
const page = defineModel<number>("page", { default: 1 });
</script>

<template>
  <Pagination
    v-model:page="page"
    :total="total"
    :items-per-page="itemsPerPage"
    :sibling-count="siblingCount"
    :aria-label="ariaLabel"
  >
    <PaginationContent v-slot="{ items }">
      <PaginationPrevious />
      <template v-for="(item, index) in items" :key="index">
        <PaginationItem
          v-if="item.type === 'page'"
          :value="item.value"
          :is-active="item.value === page"
          :aria-label="`第 ${item.value} 页`"
        >
          {{ item.value }}
        </PaginationItem>
        <PaginationEllipsis v-else />
      </template>
      <PaginationNext />
    </PaginationContent>
  </Pagination>
</template>
