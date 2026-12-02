<!-- src/components/ui/StatCard.vue -->
<template>
  <component
    :is="clickable ? 'button' : 'div'"
    :type="clickable ? 'button' : undefined"
    class="dash-stat"
    :class="[
      `dash-stat--${variant}`,
      clickable && 'text-left border-0 w-full cursor-pointer transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-mocha-800'
    ]"
  >
    <span class="dash-stat__icon" aria-hidden="true">
      <BaseIcon :name="icon" />
    </span>
    <div>
      <div>
        <span class="dash-stat__num">{{ value }}</span>
        <span class="dash-stat__unit">{{ unit }}</span>
      </div>
      <div class="dash-stat__label">{{ label }}</div>
    </div>
  </component>
</template>

<script setup>
import BaseIcon from './BaseIcon.vue';

defineProps({
  icon: { type: String, required: true },
  value: { type: [Number, String], required: true },
  unit: { type: String, required: true },
  label: { type: String, required: true },
  variant: { type: String, default: 'a' }, // a | b | c | d
  clickable: { type: Boolean, default: false }
});
</script>
