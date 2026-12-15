/** Artwork variant matching the active theme's palette. */
import { defineComponent, h, type PropType } from 'vue'
import css from './DesktopOnboarding.module.css'

/**
 * @param props - light and dark artwork URLs, the active palette, and feature-owned geometry.
 * @returns the decorative artwork for that palette.
 */
export const OnboardingIllustration = defineComponent({
  name: 'OnboardingIllustration',
  props: {
    className: { type: String, default: '' },
    src: { type: String, required: true },
    darkSrc: { type: String, required: true },
    colorScheme: { type: String as PropType<'light' | 'dark'>, required: true },
  },
  setup(props) {
    return () => h('div', { class: `${css.illustration} ${props.className}`, 'aria-hidden': 'true' }, [
      h('img', { src: props.colorScheme === 'dark' ? props.darkSrc : props.src, alt: '' }),
    ])
  },
})
