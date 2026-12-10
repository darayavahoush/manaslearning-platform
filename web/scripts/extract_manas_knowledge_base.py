import json
import os
import openpyxl
import docx

DOWNLOADS_DIR = '/Users/ananyasridhar/Downloads'
OUTPUT_DIR = '/Users/ananyasridhar/work/vaakbot/web/data/clinical'

def parse_goal_bank():
    wb = openpyxl.load_workbook(os.path.join(DOWNLOADS_DIR, 'MANAS_Goal_Bank.xlsx'), data_only=True)
    
    # Domains sheet
    domains = []
    if 'Domains' in wb.sheetnames:
        ws = wb['Domains']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                d = {headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)}
                domains.append(d)
                
    # Goals sheet
    goals = []
    if 'Goals' in wb.sheetnames:
        ws = wb['Goals']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                row_dict = {headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)}
                if row_dict.get('Goal ID'):
                    goals.append(row_dict)

    # Rules sheet
    rules = []
    if 'Rules' in wb.sheetnames:
        ws = wb['Rules']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                rules.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    # Spelling Grade Map & Rules
    spelling_map = []
    if 'Spelling_Grade_Map' in wb.sheetnames:
        ws = wb['Spelling_Grade_Map']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                spelling_map.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    return {
        'domains': domains,
        'goals': goals,
        'rules': rules,
        'spelling_grade_map': spelling_map
    }

def parse_activity_bank():
    wb = openpyxl.load_workbook(os.path.join(DOWNLOADS_DIR, 'MANAS_Activity_Bank.xlsx'), data_only=True)
    
    activities = []
    if 'Activities' in wb.sheetnames:
        ws = wb['Activities']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                act = {headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)}
                if act.get('ID') or act.get('Activity ID') or act.get('Activity'):
                    activities.append(act)

    level_variants = []
    if 'Level_Variants' in wb.sheetnames:
        ws = wb['Level_Variants']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                level_variants.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    condition_flags = []
    if 'Activity_Condition_Flags' in wb.sheetnames:
        ws = wb['Activity_Condition_Flags']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                condition_flags.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    tag_keys = []
    if 'Tag_Key' in wb.sheetnames:
        ws = wb['Tag_Key']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                tag_keys.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    return {
        'activities': activities,
        'level_variants': level_variants,
        'condition_flags': condition_flags,
        'tag_keys': tag_keys
    }

def parse_mode_adaptations():
    wb = openpyxl.load_workbook(os.path.join(DOWNLOADS_DIR, 'MANAS_Mode_Adaptation_Rules.xlsx'), data_only=True)
    
    online_rules = []
    if 'Online_Rules' in wb.sheetnames:
        ws = wb['Online_Rules']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                online_rules.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    home_rules = []
    if 'Home_Rules' in wb.sheetnames:
        ws = wb['Home_Rules']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                home_rules.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    material_substitutions = []
    if 'Material_Substitutions' in wb.sheetnames:
        ws = wb['Material_Substitutions']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                material_substitutions.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    india_home_routines = []
    if 'India_Home_Routines' in wb.sheetnames:
        ws = wb['India_Home_Routines']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                india_home_routines.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    block_templates = []
    if 'Block_Templates' in wb.sheetnames:
        ws = wb['Block_Templates']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                block_templates.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    parent_scripts = []
    if 'Parent_Scripts' in wb.sheetnames:
        ws = wb['Parent_Scripts']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                parent_scripts.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    return {
        'online_rules': online_rules,
        'home_rules': home_rules,
        'material_substitutions': material_substitutions,
        'india_home_routines': india_home_routines,
        'block_templates': block_templates,
        'parent_scripts': parent_scripts
    }

def parse_decision_rules():
    wb = openpyxl.load_workbook(os.path.join(DOWNLOADS_DIR, 'MANAS_Feedback_and_Weekly_IEP_Update.xlsx'), data_only=True)
    
    decision_codes = []
    if 'Decision_Codes' in wb.sheetnames:
        ws = wb['Decision_Codes']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                decision_codes.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    decision_rules = []
    if 'Decision_Rules' in wb.sheetnames:
        ws = wb['Decision_Rules']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                decision_rules.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    goal_progression = []
    if 'Goal_Progression_Map' in wb.sheetnames:
        ws = wb['Goal_Progression_Map']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                goal_progression.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    return {
        'decision_codes': decision_codes,
        'decision_rules': decision_rules,
        'goal_progression': goal_progression
    }

def parse_iep_checklist_pack():
    wb = openpyxl.load_workbook(os.path.join(DOWNLOADS_DIR, 'MANAS_IEP_Checklist_Agent_Pack.xlsx'), data_only=True)
    
    conditions = []
    if 'Conditions' in wb.sheetnames:
        ws = wb['Conditions']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                conditions.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    comorbidity_routing = []
    if 'Comorbidity_Routing' in wb.sheetnames:
        ws = wb['Comorbidity_Routing']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                comorbidity_routing.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    skill_ladder = []
    if 'Skill_Ladder' in wb.sheetnames:
        ws = wb['Skill_Ladder']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                skill_ladder.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    placement_rules = []
    if 'Placement_Rules' in wb.sheetnames:
        ws = wb['Placement_Rules']
        rows = list(ws.iter_rows(values_only=True))
        headers = [str(h).strip() if h else f'col_{i}' for i, h in enumerate(rows[0])]
        for r in rows[1:]:
            if any(r):
                placement_rules.append({headers[i]: (str(val).strip() if val is not None else '') for i, val in enumerate(r) if i < len(headers)})

    return {
        'conditions': conditions,
        'comorbidity_routing': comorbidity_routing,
        'skill_ladder': skill_ladder,
        'placement_rules': placement_rules
    }

def main():
    print('Starting extraction...')
    goal_bank = parse_goal_bank()
    with open(os.path.join(OUTPUT_DIR, 'goal_bank.json'), 'w') as f:
        json.dump(goal_bank, f, indent=2)
    goals_count = len(goal_bank['goals'])
    domains_count = len(goal_bank['domains'])
    print(f'Extracted Goal Bank: {goals_count} goals across {domains_count} domains')

    act_bank = parse_activity_bank()
    with open(os.path.join(OUTPUT_DIR, 'activity_bank.json'), 'w') as f:
        json.dump(act_bank, f, indent=2)
    act_count = len(act_bank['activities'])
    var_count = len(act_bank['level_variants'])
    print(f'Extracted Activity Bank: {act_count} activities, {var_count} variants')

    mode_data = parse_mode_adaptations()
    with open(os.path.join(OUTPUT_DIR, 'mode_adaptations.json'), 'w') as f:
        json.dump(mode_data, f, indent=2)
    sub_count = len(mode_data['material_substitutions'])
    rt_count = len(mode_data['india_home_routines'])
    print(f'Extracted Mode Adaptations: {sub_count} substitutions, {rt_count} routines')

    decision_data = parse_decision_rules()
    with open(os.path.join(OUTPUT_DIR, 'decision_rules.json'), 'w') as f:
        json.dump(decision_data, f, indent=2)
    dec_count = len(decision_data['decision_codes'])
    print(f'Extracted Decision Rules: {dec_count} decision codes')

    checklist_data = parse_iep_checklist_pack()
    with open(os.path.join(OUTPUT_DIR, 'skill_ladder.json'), 'w') as f:
        json.dump(checklist_data, f, indent=2)
    ladder_count = len(checklist_data['skill_ladder'])
    cond_count = len(checklist_data['conditions'])
    print(f'Extracted Skill Ladder: {ladder_count} anchors across {cond_count} conditions')

if __name__ == '__main__':
    main()
