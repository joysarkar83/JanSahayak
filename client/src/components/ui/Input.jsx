import { forwardRef } from 'react';

const Input = forwardRef(function Input({ className = '', pill = false, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={`w-full min-h-[48px] bg-surface border border-border text-ink placeholder:text-muted px-4 py-2.5 text-base transition-colors focus:border-ink focus:outline-none ${
        pill ? 'rounded-full' : 'rounded-[14px]'
      } ${className}`}
      {...props}
    />
  );
});

export default Input;
