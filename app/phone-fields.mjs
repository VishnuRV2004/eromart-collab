// Keep the country code visible without putting an incomplete number in form data.
export function watchPhoneFields(root) {
  const enhance = () => {
    for (const input of root.querySelectorAll('input[type="tel"]')) {
      if (input.parentElement?.classList.contains('qb-phone-field')) continue;
      if (/^\+91[\s()-]*/.test(input.value)) input.value = input.value.replace(/^\+91[\s()-]*/, '');
      const wrapper = document.createElement('span');
      wrapper.className = 'qb-phone-field';
      const prefix = document.createElement('span');
      prefix.className = 'qb-phone-prefix';
      prefix.setAttribute('aria-hidden', 'true');
      prefix.textContent = '+91';
      input.before(wrapper);
      wrapper.append(prefix, input);
      input.inputMode = 'tel';
      input.maxLength = 10;
    }
  };
  enhance();
  const observer = new MutationObserver(enhance);
  observer.observe(root, { childList: true, subtree: true });
  return () => observer.disconnect();
}
