require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const Course = require('./models/Course');

const seedDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("Connected to MongoDB for Seeding...");

        // 1. Create Head Admin User
        const adminEmail = "faruknabab93@gmail.com";
        let admin = await User.findOne({ email: adminEmail });

        if (!admin) {
            admin = await User.create({
                name: "Super Admin",
                email: adminEmail,
                password: "Nabab@1122", // Note: It requires password for Admin Login Step 1
                phone: "9395268948",       // For Real SMS OTPs
                role: "admin",
            });
            console.log("✅ Admin User Created:");
            console.log(`   - Email: ${adminEmail}`);
            console.log(`   - Password: Nabab@1122`);
            console.log(`   - Phone (SMS): 9395268948`);
        } else {
            // Reset password just in case it got corrupted
            admin.password = "Nabab@1122";
            await admin.save();
            console.log("✅ Admin User Already Exists (Password reset to 'Nabab@1122')");
        }

        // 2. Create a Mock Course so the Dashboard isn't empty
        const count = await Course.countDocuments();
        if (count === 0) {
            await Course.create({
                title: "Advanced Physics for JEE 2025",
                shortDescription: "Complete mechanics blueprint from zero to maximum coverage.",
                description: "This course contains 50+ hours of dedicated mechanics practice, test schedules, and live interaction recordings.",
                instructor: admin._id,
                thumbnail: "https://images.unsplash.com/photo-1636466497217-26a8cbeaf0aa?q=80&w=1000&auto=format&fit=crop",
                subject: "Physics",
                targetClass: "Class 12",
                targetExam: "JEE",
                language: "English",
                level: "Advanced",
                price: 2999,
                originalPrice: 4999,
                isFree: false,
                isPublished: true,
                whatYouLearn: ["Kinematics & NLM", "Rotational Dynamics masterclass", "Previous Year Question Hacks"],
                requirements: ["Basic calculus knowledge", "Class 11 Fundamentals"],
                chapters: [
                    {
                        title: "1. Mechanics Essentials",
                        lectures: [
                            {
                                title: "Vectors and Calculus Application",
                                videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                                duration: 120,
                                isFree: true
                            },
                            {
                                title: "Newton's Laws deeply explained",
                                videoUrl: "https://www.youtube.com/watch?v=kKKcgO1R08w",
                                duration: 90,
                                isFree: false
                            }
                        ]
                    }
                ]
            });
            console.log("✅ Seed Course Inserted into Catalog");
        } else {
            console.log("✅ Catalog already populated");
        }

        console.log("\n🚀 Seeding Complete. You can now login to the Admin Dashboard.");
        process.exit(0);
    } catch (err) {
        console.error("Seeding failed: ", err);
        process.exit(1);
    }
};

seedDB();
