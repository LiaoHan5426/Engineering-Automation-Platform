<template>
  <header class="layout-header">
    <slot />
  </header>
</template>
<style scoped lang="scss">
@layer components {
  .layout-header {
    grid-row: 1;
    grid-column: 1 / -1;
    min-width: 0;
  }
}
</style>
