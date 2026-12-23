<script setup lang="ts">
import { Button } from "@eap/ui";

function goPortal() {
  window.location.href = "/";
}
</script>

<template>
  <div id="login-page" style="padding: 40px; font-family: sans-serif">
    <h1>EAP Login</h1>
    <Button id="login-submit" @click="goPortal">进入门户</Button>
  </div>
</template>
