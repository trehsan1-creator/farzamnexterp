<script setup lang="ts">
import { useId } from 'vue'

defineProps<{ entry?: boolean }>()

const id = useId()
const paint = (part: string) => `url(#${id}-${part})`
const crest = 'M-6 254 C147 190 135 100 274 18'
const lip = 'M-6 270 C100 221 182 258 274 179'
</script>

<template>
  <svg v-if="entry" viewBox="0 0 1200 700" preserveAspectRatio="none" aria-hidden="true" focusable="false" class="fz-entry-curve">
    <defs>
      <linearGradient :id="id + '-pearl'" x1="0" y1="0" x2=".95" y2=".85">
        <stop stop-color="var(--fz-entry-sheen)" />
        <stop offset="1" stop-color="var(--fz-entry-sheen)" stop-opacity="0" />
      </linearGradient>
      <linearGradient :id="id + '-edge'" x1="1" y1="0" x2=".35" y2="1">
        <stop stop-color="var(--fz-entry-ribbon)" stop-opacity=".85" />
        <stop offset=".65" stop-color="var(--fz-entry-ribbon)" stop-opacity=".75" />
        <stop offset="1" stop-color="var(--fz-entry-ribbon)" stop-opacity="0" />
      </linearGradient>
      <linearGradient :id="id + '-petrol'" x1="1" y1=".35" x2=".15" y2=".85">
        <stop stop-color="var(--fz-entry-depth)" />
        <stop offset="1" stop-color="var(--fz-entry-ribbon)" stop-opacity=".45" />
      </linearGradient>
      <radialGradient :id="id + '-glow'">
        <stop stop-color="var(--fz-flare)" stop-opacity=".7" />
        <stop offset=".28" stop-color="var(--fz-accent)" stop-opacity=".27" />
        <stop offset="1" stop-color="var(--fz-accent)" stop-opacity="0" />
      </radialGradient>
      <linearGradient :id="id + '-gold'" x1=".2" y1=".9" x2=".85" y2=".1">
        <stop stop-color="var(--fz-flare)" stop-opacity="0" />
        <stop offset=".47" stop-color="var(--fz-flare)" />
        <stop offset=".8" stop-color="var(--fz-entry-sheen)" stop-opacity=".34" />
        <stop offset="1" stop-color="var(--fz-entry-sheen)" stop-opacity="0" />
      </linearGradient>
      <clipPath :id="id + '-right-clip'">
        <path d="M512 700C623 578 757 569 861 446C1005 278 1074 94 1200 0V700Z" />
      </clipPath>
    </defs>

    <g class="fz-entry-desktop-wave">
      <path d="M0 0H531C446 73 400 148 289 176C169 205 96 264 0 413Z" :fill="paint('pearl')" />
      <path d="M0 21C160 33 310 38 411 0H459C332 118 159 99 0 295Z" :fill="paint('pearl')" opacity=".5" />
      <path d="M0 700C89 643 167 599 253 630C378 675 469 637 556 509C667 345 811 400 945 204L1053 0H1200V700Z" :fill="paint('pearl')" />
      <path d="M438 700C627 564 668 466 801 402C942 333 941 153 1038 0H1200V700Z" :fill="paint('edge')" />
      <path d="M512 700C623 578 757 569 861 446C1005 278 1074 94 1200 0V700Z" :fill="paint('petrol')" />
      <ellipse cx="903" cy="400" rx="157" ry="62" transform="rotate(-51 903 400)" :fill="paint('glow')" :clip-path="paint('right-clip')" />
      <path d="M512 700C623 578 757 569 861 446C1005 278 1074 94 1200 0" fill="none" :stroke="paint('gold')" stroke-width="2.5" />
      <path d="M803 700C963 633 1020 532 1200 458V700Z" fill="var(--fz-entry-depth)" />
      <ellipse cx="288" cy="248" rx="174" ry="31" transform="rotate(-25 288 248)" :fill="paint('glow')" class="fz-entry-desktop-left-glow" />
      <path d="M0 496C143 429 169 264 387 205C461 182 488 146 559 106" fill="none" :stroke="paint('gold')" opacity=".32" />
    </g>

    <g class="fz-entry-mobile-wave">
      <path d="M0 0H836C744 38 626 71 441 89C235 106 88 158 0 255Z" :fill="paint('pearl')" />
      <path d="M0 0H1005C788 55 714 85 441 89C235 106 88 158 0 255V0Z" :fill="paint('edge')" opacity=".35" />
      <ellipse class="fz-entry-mobile-glow" cx="250" cy="120" rx="250" ry="36" transform="rotate(-12 250 120)" :fill="paint('glow')" opacity=".7" />
      <path d="M0 255C88 158 235 106 441 89C626 71 744 38 836 0" fill="none" :stroke="paint('gold')" stroke-width="2" />
      <path class="fz-entry-mobile-warm-fold" d="M0 619C190 535 332 550 505 638C701 737 980 596 1200 526V700H0Z" :fill="paint('pearl')" />
      <path class="fz-entry-mobile-petrol" d="M686 700C808 648 1072 655 1200 565V700Z" :fill="paint('petrol')" opacity=".8" />
      <path class="fz-entry-mobile-petrol" d="M686 700C808 648 1072 655 1200 565" fill="none" :stroke="paint('gold')" stroke-width="2" />
    </g>
  </svg>

  <svg v-else viewBox="0 0 260 280" preserveAspectRatio="none" aria-hidden="true" focusable="false" class="fz-curve">
    <defs>
      <linearGradient :id="id + '-fold'" x1="0" y1="0" x2="0.35" y2="1">
        <stop stop-color="var(--color-petrol-600)" stop-opacity="0" />
        <stop offset=".64" stop-color="var(--color-petrol-950)" stop-opacity=".68" />
        <stop offset="1" stop-color="var(--color-petrol-600)" stop-opacity=".42" />
      </linearGradient>
      <linearGradient :id="id + '-rim'" x1="0" y1=".9" x2=".95" y2=".23">
        <stop stop-color="var(--fz-accent)" stop-opacity=".12" />
        <stop offset=".25" stop-color="var(--fz-flare)" />
        <stop offset=".39" stop-color="var(--fz-accent)" />
        <stop offset=".62" stop-color="var(--color-petrol-200)" stop-opacity=".5" />
        <stop offset="1" stop-color="var(--color-petrol-100)" stop-opacity=".04" />
      </linearGradient>
      <radialGradient :id="id + '-bloom'" cx=".5" cy=".5" r=".5">
        <stop stop-color="var(--fz-flare)" stop-opacity=".88" />
        <stop offset=".23" stop-color="var(--fz-accent)" stop-opacity=".36" />
        <stop offset=".57" stop-color="var(--color-petrol-300)" stop-opacity=".16" />
        <stop offset="1" stop-color="var(--color-petrol-400)" stop-opacity="0" />
      </radialGradient>
      <linearGradient :id="id + '-shade'" x1="0" x2="0" y1="0" y2="1">
        <stop stop-color="var(--color-petrol-950)" stop-opacity="0" />
        <stop offset=".62" stop-color="var(--color-petrol-950)" stop-opacity=".78" />
        <stop offset="1" stop-color="var(--color-petrol-950)" stop-opacity="0" />
      </linearGradient>
      <clipPath :id="id + '-cut'"><path :d="crest + ' V-10 H-6Z'" /></clipPath>
      <clipPath :id="id + '-base'"><path :d="lip + ' V-10 H-6Z'" /></clipPath>
    </defs>
    <path d="M0 280 Q115 222 260 48 V280Z" :fill="paint('shade')" />
    <g :clip-path="paint('base')">
      <path d="M-6 254 C147 190 135 100 274 18 V280 H-6Z" :fill="paint('fold')" />
      <ellipse cx="209" cy="230" rx="180" ry="80" transform="rotate(-20 209 230)" :fill="paint('bloom')" />
      <path :d="lip" fill="none" stroke="var(--fz-flare)" stroke-opacity=".36" stroke-width="1.6" />
    </g>
    <g :clip-path="paint('cut')">
      <ellipse cx="78" cy="207" rx="156" ry="98" transform="rotate(-36 78 207)" :fill="paint('bloom')" />
      <path :d="crest" :stroke="paint('rim')" stroke-width="3" fill="none" />
    </g>
  </svg>
</template>
