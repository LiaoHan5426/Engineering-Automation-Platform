<template>
  <footer class="layout-footer">
    <slot />
  </footer>
</template>
<style scoped lang="scss">
@layer components {
  .layout-footer {
    grid-row: 3;
    grid-column: 1 / -1;
    min-width: 0;
  }
}
</style>
