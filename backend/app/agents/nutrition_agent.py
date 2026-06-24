def calculate_nutrition_recommendation(
    age: int,
    gender: str,
    height_cm: float,
    weight_kg: float,
    activity_level: str,
    goal: str
) -> dict:
    """
    Calculate personalized BMR, TDEE, calorie goal, macro split and expected weight changes.
    Formula: Mifflin-St Jeor.
    """
    # 1. BMR Calculation
    gender_clean = str(gender).strip().lower() if gender else "other"
    if gender_clean in ["male", "m", "man"]:
        bmr = 10.0 * weight_kg + 6.25 * height_cm - 5.0 * age + 5.0
    elif gender_clean in ["female", "f", "woman"]:
        bmr = 10.0 * weight_kg + 6.25 * height_cm - 5.0 * age - 161.0
    else:
        # Neutral average
        bmr = 10.0 * weight_kg + 6.25 * height_cm - 5.0 * age - 78.0

    # 2. TDEE Calculation
    activity_clean = str(activity_level).strip().lower() if activity_level else "sedentary"
    if "sedentary" in activity_clean:
        activity_multiplier = 1.2
    elif "light" in activity_clean:
        activity_multiplier = 1.375
    elif "moderate" in activity_clean:
        activity_multiplier = 1.55
    elif "very" in activity_clean or "highly" in activity_clean or "active" in activity_clean:
        activity_multiplier = 1.725
    elif "extra" in activity_clean or "extreme" in activity_clean:
        activity_multiplier = 1.9
    else:
        activity_multiplier = 1.2

    tdee = bmr * activity_multiplier

    # 3. Goal-based Calories and expected weekly change
    goal_clean = str(goal).strip().lower() if goal else "maintenance"
    if goal_clean in ["weight_loss", "fat_loss", "lose", "cut", "diet"]:
        target_calories = tdee - 500.0
        expected_weekly_weight_change = -0.5
    elif goal_clean in ["muscle_gain", "bulk", "gain", "grow"]:
        target_calories = tdee + 300.0
        expected_weekly_weight_change = 0.25
    else:
        target_calories = tdee
        expected_weekly_weight_change = 0.0

    # Safe floor for calories
    min_calories = 1200.0 if gender_clean in ["female", "f"] else 1500.0
    target_calories = max(min_calories, target_calories)

    # 4. Macronutrients recommendations
    # Protein: 2.0g per kg of body weight (4 kcal/g)
    protein_g = 2.0 * weight_kg
    # Safety check: protein shouldn't exceed 45% of total calories
    max_protein_g = (target_calories * 0.45) / 4.0
    if protein_g > max_protein_g:
        protein_g = max_protein_g

    # Fat: 25% of total calories (9 kcal/g)
    fat_g = (target_calories * 0.25) / 9.0

    # Carbs: Remaining calories (4 kcal/g)
    protein_kcal = protein_g * 4.0
    fat_kcal = fat_g * 9.0
    remaining_kcal = target_calories - (protein_kcal + fat_kcal)
    carb_g = max(0.0, remaining_kcal / 4.0)

    return {
        "calories": int(round(target_calories)),
        "protein": round(protein_g, 1),
        "carbs": round(carb_g, 1),
        "fats": round(fat_g, 1),
        "expected_weekly_weight_change": expected_weekly_weight_change
    }
