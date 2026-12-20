import Button, { type ButtonProps } from "@cloudscape-design/components/button";

interface IconButtonProps {
  icon: ButtonProps["iconName"];
  label: string;
  disabled?: boolean;
  onClick: () => void;
}

export default function IconButton({
  icon,
  label,
  disabled,
  onClick,
}: IconButtonProps) {
  return (
    <span title={label}>
      <Button
        variant="icon"
        iconName={icon}
        ariaLabel={label}
        disabled={disabled}
        onClick={onClick}
      />
    </span>
  );
}
