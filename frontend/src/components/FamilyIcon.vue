<script setup>
// Original artwork. Colors come from CSS variables set by the parent:
// --icon-bg, --icon-face, --icon-hair, --icon-eye
defineProps({
  kind: {
    type: String,
    required: true,
    validator: (v) => ['man', 'woman', 'dog', 'cat'].includes(v),
  },
})
</script>

<template>
  <svg class="family-icon" viewBox="0 0 100 100" aria-hidden="true">
    <circle class="bg" cx="50" cy="50" r="50" />

    <g v-if="kind === 'man'">
      <path class="face" d="M17.500 88C22 75 34 69 50 69s28 6 32.500 19A50 50 0 0 1 17.500 88z" />
      <path class="hair" d="M39 69l11 15 11-15z" />
      <path class="face" d="M43 56h14v13l-7 8-7-8z" />
      <ellipse class="face" cx="50" cy="43" rx="16" ry="19" />
      <path class="hair" d="M33 43c-3-17 4-27 18-27 13 0 19 10 16 27-2-6-3-9-5-12-8 2-17 1-23-2-3 4-4 8-6 14z" />
    </g>

    <g v-else-if="kind === 'woman'">
      <path class="hair" d="M50 14c-18 0-25 12-25 27 0 13-1 22-6 30 10 5 20 4 31 4s21 1 31-4c-5-8-6-17-6-30 0-15-7-27-25-27z" />
      <path class="face" d="M19 89c4-11 13-16.500 25-18V56h12v15c12 1.500 21 7 25 18A50 50 0 0 1 19 89z" />
      <ellipse class="face" cx="50" cy="43" rx="15.500" ry="18.500" />
      <path class="hair" d="M33 45c8-3 16-9 20-18 3 8 8 14 14 18 2-17-4-27-17-27S31 28 33 45z" />
    </g>

    <g v-else-if="kind === 'dog'">
      <path class="face" d="M50 20c-17 0-25 10-25 25 0 8 3 13 7 17 2 13 8 20 18 20s16-7 18-20c4-4 7-9 7-17 0-15-8-25-25-25z" />
      <path class="hair" d="M37 22c-14-3-24 9-25 27-1 13 4 20 10 19 8-1 8-15 11-27 1-7 3-13 4-19z" />
      <path class="hair" d="M63 22c14-3 24 9 25 27 1 13-4 20-10 19-8-1-8-15-11-27-1-7-3-13-4-19z" />
      <circle class="eye" cx="41" cy="46" r="3.500" />
      <circle class="eye" cx="59" cy="46" r="3.500" />
      <path class="eye" d="M42 59c0-3 4-4 8-4s8 1 8 4c0 4-5 7-8 7s-8-3-8-7z" />
      <path class="line" d="M50 65v5m-7 1c2 4 6 3 7-1 1 4 5 5 7 1" />
    </g>

    <g v-else-if="kind === 'cat'">
      <path class="face" d="M23 20c1-3 4-3 6-1l13 12c5-1 11-1 16 0l13-12c2-2 5-2 6 1 3 11 4 22 3 33-1 17-13 28-30 28S21 70 20 53c-1-11 0-22 3-33z" />
      <path class="hair" d="M27 27l9 9c-4 2-7 5-9 9-1-6-1-12 0-18zM73 27l-9 9c4 2 7 5 9 9 1-6 1-12 0-18z" />
      <ellipse class="eye" cx="38" cy="51" rx="3.500" ry="4.500" />
      <ellipse class="eye" cx="62" cy="51" rx="3.500" ry="4.500" />
      <path class="eye" d="M45 60h10l-5 5z" />
      <path class="line" d="M43 69c3 3 6 2 7-2 1 4 4 5 7 2M34 61l-20-4M34 66l-19 3M66 61l20-4M66 66l19 3" />
    </g>
  </svg>
</template>

<style scoped>
.family-icon { display: block; width: 100%; height: 100%; }
.bg { fill: var(--icon-bg); }
.face { fill: var(--icon-face); }
.hair { fill: var(--icon-hair); }
.eye { fill: var(--icon-eye); }
.line { fill: none; stroke: var(--icon-eye); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
</style>
