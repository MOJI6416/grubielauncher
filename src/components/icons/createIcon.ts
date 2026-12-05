import {
  createElement,
  forwardRef,
  type ForwardRefExoticComponent,
  type RefAttributes,
  type SVGProps,
} from "react";

export type IconNode = ReadonlyArray<readonly [string, Readonly<Record<string, string>>]>;

export type IconProps = SVGProps<SVGSVGElement> & {
  size?: number | string;
  strokeWidth?: number | string;
  absoluteStrokeWidth?: boolean;
};

export type IconComponent = ForwardRefExoticComponent<
  Omit<IconProps, "ref"> & RefAttributes<SVGSVGElement>
>;

export function createIcon(name: string, node: IconNode): IconComponent {
  const Icon = forwardRef<SVGSVGElement, Omit<IconProps, "ref">>(
    (
      { size = 24, strokeWidth = 1.5, absoluteStrokeWidth, className, children, ...rest },
      ref,
    ) =>
      createElement(
        "svg",
        {
          ref,
          xmlns: "http://www.w3.org/2000/svg",
          width: size,
          height: size,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: absoluteStrokeWidth
            ? (Number(strokeWidth) * 24) / Number(size)
            : strokeWidth,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": rest["aria-label"] ? undefined : true,
          className: className ? `icon icon-${name} ${className}` : `icon icon-${name}`,
          ...rest,
        },
        ...node.map(([tag, attrs], index) => createElement(tag, { key: index, ...attrs })),
        children,
      ),
  );
  Icon.displayName = name;
  return Icon;
}
