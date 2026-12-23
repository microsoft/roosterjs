# Content Model architecture

Read this reference before changing model structure or formats. Follow
[AGENTS.md](../../AGENTS.md) for policy and
[repository patterns](repository-patterns.md) for helper discovery and conversion
contracts. This is a navigation guide; verify current types before implementation.

## Node hierarchy

The Content Model is a tree with three node levels: BlockGroup -> Block -> Segment.

```text
ContentModelDocument (root BlockGroup)
  blocks: ContentModelBlock[]
    ContentModelParagraph (Block)
      segments: ContentModelSegment[]
        ContentModelText
        ContentModelImage
        ContentModelBr
        ContentModelSelectionMarker
        ContentModelGeneralSegment
        ContentModelEntity (inline)
    ContentModelTable (Block)
      rows -> cells: ContentModelTableCell[] (BlockGroup)
    ContentModelDivider (Block)
    ContentModelEntity (block-level)
    BlockGroups that are also Blocks
      ContentModelListItem
      ContentModelFormatContainer
      ContentModelGeneralBlock
```

### BlockGroups

| Type              | HTML                          | Key properties                                       |
| ----------------- | ----------------------------- | ---------------------------------------------------- |
| `Document`        | Root                          | `blocks`, optional `format` for document defaults    |
| `ListItem`        | `<li>`                        | `blocks`, `levels`, `formatHolder` (SelectionMarker) |
| `TableCell`       | `<td>`, `<th>`                | `blocks`, `spanLeft`, `spanAbove`, `isHeader`        |
| `FormatContainer` | `<div>`, `<blockquote>`, etc. | `blocks`, `tagName`                                  |
| `General`         | Other block element           | `blocks`, `element`                                  |

### Blocks

| Type        | Key properties                                         |
| ----------- | ------------------------------------------------------ |
| `Paragraph` | `segments`, `isImplicit`, `decorator`, `segmentFormat` |
| `Table`     | `rows`, `widths`, `format`                             |
| `Divider`   | `tagName` (`hr` or `div`), `isSelected`                |
| `Entity`    | `wrapper`, `entityFormat`; may also be a Segment       |

### Segments

| Type              | Key properties                                      |
| ----------------- | --------------------------------------------------- |
| `Text`            | `text`                                              |
| `Image`           | `src`, `alt`, `title`, `isSelectedAsImageSelection` |
| `Br`              | Base segment properties                             |
| `SelectionMarker` | `isSelected`                                        |
| `General`         | `element`; also a BlockGroup                        |
| `Entity`          | `wrapper`, `entityFormat`; also usable as a Block   |

Segments carry `format: ContentModelSegmentFormat` and optional `link` and `code`
decorators.

## Formats

Formats are flat objects composed from single-purpose format parts that map to
CSS properties. See the actual format interfaces for exact supported fields.

| Format type                       | Used on                            | Representative properties                                   |
| --------------------------------- | ---------------------------------- | ----------------------------------------------------------- |
| `ContentModelBlockFormat`         | Paragraphs, containers, list items | Margins, padding, alignment, direction, borders, background |
| `ContentModelSegmentFormat`       | Segments                           | Color, font, decoration, vertical alignment, line height    |
| `ContentModelListItemLevelFormat` | List levels                        | List style, spacing, direction, `startNumberOverride`       |
| `ContentModelTableFormat`         | Tables                             | Block properties, table layout, border collapse             |
| `ContentModelTableCellFormat`     | Table cells                        | Block properties, vertical alignment, word break            |
| `ContentModelImageFormat`         | Images                             | Segment properties, dimensions, spacing, borders, float     |

## Type navigation

Types live under `packages/roosterjs-content-model-types/lib/`:

```text
contentModel/
  block/          ContentModelBlock, Paragraph, Table, Divider
  blockGroup/     Document, ListItem, TableCell, FormatContainer, GeneralBlock
  segment/        Text, Image, Br, SelectionMarker, GeneralSegment
  format/         Format types and formatParts/ CSS-mapping contracts
  decorator/      Link, Code, ListLevel
  entity/         ContentModelEntity
  common/         Selectable, MutableMark, ContentModelWithFormat
context/          Conversion contexts, ElementProcessor, FormatParser
```
