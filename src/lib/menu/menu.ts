export interface MenuItem {
    label: string;
    /** The Font Awesome classes. Null: the item leads to the website of LinkLink, and has the icon for that. */
    icon: string | null;
    /** Second line, for example why the item is not available. */
    hint?: string;
    is_disabled?: boolean;
    is_destructive?: boolean;
    onselect: () => void;
}

export interface MenuGroup {
    title?: string;
    items: MenuItem[];
}
