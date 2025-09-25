# 🖥️ PC Builder Application

**👨‍💻 Built by: Krish Bhalerao (@NoTKrisHisOp)**

A full-stack web application that helps users select compatible PC components and build their ideal computer configuration with real-time compatibility checking and cost calculation.

🌟 **[View Project Showcase](PROJECT_SHOWCASE.md)** | 🔗 **[Live on GitHub](https://github.com/NoTKrisHisOp/pc-builder)**

## Features

- **Component Selection**: Choose from various PC components including:
  - CPUs (Intel and AMD)
  - Motherboards
  - Memory (RAM)
  - Graphics Cards
  - Storage (SSD/HDD)
  - Power Supplies
  - Cases

- **Compatibility Checking**: Automatic validation to ensure selected components are compatible with each other

- **Admin Panel**: Administrative interface to manage components and view configurations

- **Database Integration**: SQLite database to store component information and user configurations

## Technology Stack

- **Frontend**: HTML, CSS, JavaScript
- **Backend**: Node.js with Express.js
- **Database**: SQLite3
- **Additional**: CORS enabled for cross-origin requests

## Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/yourusername/pc-builder.git
   cd pc-builder
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the server:
   ```bash
   node backend/server.js
   ```

4. Open your browser and navigate to `http://localhost:3000`

## Project Structure

```
pc-builder/
├── frontend/
│   ├── index.html          # Main user interface
│   ├── admin.html          # Admin panel
│   ├── app.js             # Frontend JavaScript
│   └── style.css          # Styling
├── backend/
│   ├── server.js          # Express server
│   ├── routes.js          # API routes
│   └── database.js        # Database operations
├── data/
│   ├── pcbuilder.db       # SQLite database
│   ├── schema.sql         # Database schema
│   └── compatibility.json # Component compatibility rules
└── README.md
```

## API Endpoints

- `GET /api/components/:type` - Get components by type
- `POST /api/components` - Add new component (Admin)
- `PUT /api/components/:id` - Update component (Admin)
- `DELETE /api/components/:id` - Delete component (Admin)
- `POST /api/check-compatibility` - Check component compatibility
- `POST /api/configurations` - Save PC configuration
- `GET /api/configurations` - Get saved configurations

## Usage

### For Users:
1. Visit the main page to start building your PC
2. Select components from different categories
3. The system will automatically check compatibility
4. Save your configuration when complete

### For Administrators:
1. Access the admin panel at `/admin.html`
2. Add, edit, or remove components
3. View and manage saved configurations

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

This project is open source and available under the [MIT License](LICENSE).

## Author

Krish Bhalerao
Email: krishbhalerao9@gmail.com