# LeatherOps Component Guide

## Overview
This SaaS application is built with a component-driven architecture using React, TypeScript, and Tailwind CSS v4. The design follows an 8px grid system with warm earthy colors inspired by leather goods.

## Design Tokens

### Color Palette
- **Primary (Dark Brown)**: `#5d4037` - Main brand color, used for primary actions
- **Secondary (Tan)**: `#d4a574` - Accent color for highlights and secondary elements
- **Accent (Muted Green)**: `#9caf88` - Success states and accent highlights
- **Muted (Cream)**: `#f5f1ed` - Backgrounds and subtle elements
- **Destructive**: `#c84545` - Error states and warnings
- **Background**: `#faf8f5` - Main app background
- **Foreground**: `#3d2f28` - Primary text color

### Typography
- **Font Family**: Inter (400, 500, 600, 700)
- **Base Size**: 16px
- **Scale**: Uses Tailwind's default scale (sm, base, lg, xl, 2xl, etc.)

### Spacing
Based on 8px grid: 0.5, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32

### Border Radius
- sm: ~8px
- md: ~10px
- lg: 12px (default)
- xl: ~16px

## Component Structure

### Layout Components

#### `/src/app/components/layouts/MainLayout.tsx`
Main application layout with top navigation and sidebar.

#### `/src/app/components/navigation/TopNavigation.tsx`
Fixed top navigation bar with logo, search, notifications, and user profile.

#### `/src/app/components/navigation/LeftSidebar.tsx`
Fixed left sidebar with navigation links and quick access to pricing calculator.

### Page Components

#### `/src/app/pages/Dashboard.tsx`
- Summary statistics cards
- Revenue trend chart (Recharts)
- Recent jobs list
- Quick action buttons

#### `/src/app/pages/ProductionBoard.tsx`
- Kanban-style board with drag-and-drop (react-dnd)
- 6 columns: New Orders, Design, Cutting, Stitching, Quality Check, Completed
- Job cards with client info, product type, priority, and pricing
- Integrated pricing calculator drawer

#### `/src/app/pages/Orders.tsx`
Table view of all orders with filtering and search.

#### `/src/app/pages/Clients.tsx`
Grid view of client cards with contact information and statistics.

#### `/src/app/pages/Inventory.tsx`
Material inventory management with stock levels and alerts.

#### `/src/app/pages/Reports.tsx`
Analytics dashboard with charts (production pipeline, product distribution).

#### `/src/app/pages/Settings.tsx`
Application settings including profile, notifications, security, and business configuration.

### Feature Components

#### `/src/app/components/kanban/KanbanColumn.tsx`
Kanban column with drop zone for drag-and-drop functionality.

#### `/src/app/components/kanban/JobCard.tsx`
Draggable job card displaying job information with visual priority and status indicators.

#### `/src/app/components/modals/JobCardModal.tsx`
Detailed job view and editing modal with:
- Client details
- Product information
- Materials list
- Pricing summary
- Notes and attachments
- Status/priority controls

#### `/src/app/components/modals/AddJobModal.tsx`
Form modal for creating new production jobs.

#### `/src/app/components/pricing/PricingCalculatorDrawer.tsx`
Side drawer with comprehensive pricing calculator:
- Material cost calculation
- Labor hours and rates
- Overhead percentage
- Profit margin
- Real-time price breakdown

### Utility Components

#### `/src/app/components/PriorityBadge.tsx`
Badge component showing job priority (Low, Medium, High, Urgent).

#### `/src/app/components/StatusBadge.tsx`
Badge component showing job status (New, Design, Cutting, etc.).

#### `/src/app/components/EmptyState.tsx`
Reusable empty state component with icon, title, description, and optional action.

#### `/src/app/components/skeletons/JobCardSkeleton.tsx`
Loading skeleton states for job cards and Kanban columns.

## Data Layer

### `/src/app/types/index.ts`
TypeScript interfaces and types:
- `Job` - Production job with status, priority, pricing
- `Material` - Inventory material with cost and stock
- `Client` - Customer information
- `PricingCalculation` - Pricing breakdown structure

### `/src/app/data/mockData.ts`
Mock data for development and demonstration:
- `mockJobs` - Sample production jobs
- `mockMaterials` - Sample materials inventory
- `mockClients` - Sample client list
- `revenueData` - Chart data

## Routing

### `/src/app/routes.ts`
React Router configuration using Data Router pattern:
- `/` - Dashboard
- `/board` - Production Board
- `/orders` - Orders list
- `/clients` - Clients list
- `/inventory` - Inventory management
- `/reports` - Analytics and reports
- `/settings` - Application settings

## Key Features

### Drag and Drop
- Powered by `react-dnd` with HTML5 backend
- Drag job cards between Kanban columns
- Visual feedback during drag operations
- Automatic status updates on drop

### Charts and Visualization
- Built with `recharts` library
- Line charts for revenue trends
- Bar charts for production pipeline
- Pie charts for product distribution
- Responsive and interactive

### Toast Notifications
- Using `sonner` library
- Success confirmations
- Error messages
- Info notifications

### Form Handling
- Controlled components with React state
- Validation and error handling
- Consistent styling with shadcn/ui

## Design Patterns

### Component Composition
Components are small, focused, and reusable. Complex UIs are built by composing smaller components.

### Props Interface
All components use TypeScript interfaces for props with clear naming and types.

### State Management
- Local state with `useState` for UI interactions
- Props drilling for passing data between components
- Ready for Context API or state management library if needed

### Responsive Design
- Desktop-first approach as specified
- Tailwind responsive classes (md:, lg:) for adaptability
- Fixed sidebar and navigation for desktop experience

## Developer Guidelines

### Creating New Components
1. Create component file in appropriate directory
2. Define TypeScript interface for props
3. Use Tailwind classes for styling
4. Follow 8px spacing grid
5. Ensure accessibility (ARIA labels, keyboard navigation)
6. Add hover states for interactive elements

### Styling Conventions
- Use Tailwind utility classes
- Leverage design tokens from theme.css
- Maintain consistent spacing (multiples of 8px)
- Use semantic color names (primary, secondary, accent)

### File Organization
```
/src/app/
  ├── components/
  │   ├── layouts/
  │   ├── navigation/
  │   ├── kanban/
  │   ├── modals/
  │   ├── pricing/
  │   ├── skeletons/
  │   └── ui/ (shadcn/ui components)
  ├── pages/
  ├── data/
  ├── types/
  ├── routes.ts
  └── App.tsx
```

## Backend Integration

The frontend is ready for Spring Boot backend integration:

### API Endpoints (Expected)
- `GET /api/jobs` - Fetch all jobs
- `POST /api/jobs` - Create new job
- `PUT /api/jobs/:id` - Update job
- `DELETE /api/jobs/:id` - Delete job
- `GET /api/clients` - Fetch clients
- `GET /api/materials` - Fetch inventory
- `GET /api/reports/revenue` - Revenue data

### Data Flow
1. Replace mock data imports with API calls
2. Use `fetch` or `axios` for HTTP requests
3. Add loading states (use existing skeletons)
4. Handle errors with toast notifications
5. Implement authentication/authorization

## Accessibility Features
- Semantic HTML elements
- ARIA labels on interactive elements
- Keyboard navigation support
- Focus indicators
- Sufficient color contrast
- Screen reader friendly

## Performance Considerations
- React Router for code splitting
- Lazy loading for heavy components
- Optimized re-renders with proper state management
- Memoization where appropriate

---

**Note**: This is a production-ready UI foundation. Replace mock data with real API calls when integrating with the Spring Boot backend.
